import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient, withRetry } from '@/lib/supabase'
import { logAffiliateEvent, logError } from '@/lib/error-logger'

// A failed redirect used to leave nothing behind: logAffiliateEvent only writes
// to the console, so a 404 on /go/ was invisible in the data. Failures are now
// recorded in affiliate_clicks, the same table as successful clicks, with
// tool_id null and a prefixed tool_slug so they can never be counted as clicks.
// Prefixes: "redirect_fail:" for a person, "redirect_fail_bot:" for a crawler.
// The visitor's real address. Behind Cloudflare, x-forwarded-for holds the
// Cloudflare edge, which is why every stored click IP was an AS13335 address
// and no traffic analysis was possible. CF-Connecting-IP is the client.
function clientIp(headers: Headers) {
  const cf = headers.get('cf-connecting-ip')?.trim()
  if (cf) return cf
  const real = headers.get('x-real-ip')?.trim()
  if (real) return real
  return (headers.get('x-forwarded-for') || '').split(',')[0].trim()
}

// Requests that are not a person opening a page: crawlers, link scanners,
// command-line clients, and our own end-to-end suite. They still get the
// redirect, they are just not written into affiliate_clicks as a click.
const BOT_UA =
  /bot|crawl|spider|slurp|curl\/|wget|python-|headless|preview|facebookexternalhit|monitor|uptime|playwright|futureagent-e2e|serpstat|ahrefs|semrush/i

async function logRedirectFailure(
  supabase: ReturnType<typeof createAdminClient>,
  slug: string,
  reason: string,
  headers: Headers
) {
  const userAgent = headers.get('user-agent') || ''
  const prefix = BOT_UA.test(userAgent) ? 'redirect_fail_bot:' : 'redirect_fail:'
  try {
    const { error } = await supabase.from('affiliate_clicks').insert({
      tool_id: null,
      tool_slug: `${prefix}${slug}`,
      user_ip: clientIp(headers),
      user_agent: userAgent,
      referrer: headers.get('referer') || '',
    })
    if (error) throw new Error(error.message)
  } catch (err) {
    // Never let logging break the response the visitor gets.
    logError(err instanceof Error ? err : String(err), {
      page: '/go/' + slug,
      action: 'redirect_failure_insert',
      metadata: { reason },
    })
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const supabase = createAdminClient()
  const { slug } = await params

  if (!slug) {
    logAffiliateEvent('redirect_failure', 'unknown', { reason: 'missing slug' })
    return new NextResponse('Link not found', { status: 404 })
  }

  // Find affiliate link by slug (with retry)
  let link: { target_url: string; tool_id: string } | null = null

  try {
    link = await withRetry(async () => {
      const { data, error } = await supabase
        .from('affiliate_links')
        .select('target_url, tool_id')
        .eq('slug', slug)
        // maybeSingle, not single: a missing row must fall through to the tool
        // lookup below, and single() throws on zero rows, which sent every
        // unknown slug straight to a 404 before the fallback could run.
        .maybeSingle()

      if (error) throw new Error(error.message)
      return data
    })
  } catch (error) {
    logAffiliateEvent('redirect_failure', slug, {
      error: error instanceof Error ? error.message : 'Unknown error'
    })
    await logRedirectFailure(supabase, slug, 'lookup_error', req.headers)
    return new NextResponse('Link not found', { status: 404 })
  }

  if (!link) {
    // A tool's page links to /go/<affiliate slug>, and those slugs do not always
    // match the tool's own slug (Grok Build's affiliate row is still "cursor",
    // CustomGPT.ai's is "customgpt-ai"). Anyone writing /go/<tool slug> by hand
    // got a 404, so fall back to the tool's affiliate row, then to its website.
    const { data: tool } = await supabase
      .from('ai_tools')
      .select('id, slug, website_url')
      .eq('slug', slug)
      .maybeSingle()

    if (tool) {
      const { data: byTool } = await supabase
        .from('affiliate_links')
        .select('target_url, tool_id')
        .eq('tool_id', tool.id)
        .maybeSingle()

      if (byTool) {
        link = byTool
      } else if (tool.website_url) {
        // No affiliate row yet: still send the visitor on, and still record the
        // click. Returning early here meant the tool pages that had no
        // affiliate row recorded nothing, so their traffic was invisible.
        link = { target_url: tool.website_url, tool_id: tool.id }
        logAffiliateEvent('redirect_success', slug, { via: 'website_url' })
      }
    }
  }

  if (!link) {
    logAffiliateEvent('redirect_failure', slug, { reason: 'link not found' })
    await logRedirectFailure(supabase, slug, 'link_not_found', req.headers)
    return new NextResponse('Link not found', { status: 404 })
  }

  // Log click (non-blocking with retry)
  const headers = req.headers
  const userIp = clientIp(headers)
  const userAgent = headers.get('user-agent') || ''
  const referrer = headers.get('referer') || ''

  // A crawler or our own test suite is not a click. Redirect them, do not
  // count them: they were 200+ of the 341 rows in the week this was written.
  const ua = req.headers.get('user-agent') || ''
  if (BOT_UA.test(ua)) {
    logAffiliateEvent('redirect_success', slug, { counted: false, reason: 'non-human user agent' })
    return NextResponse.redirect(link.target_url, 302)
  }

  // Fire and forget - don't block the redirect
  withRetry(async () => {
    const { error: clickError } = await supabase
      .from('affiliate_clicks')
      .insert({
        tool_id: link!.tool_id,
        tool_slug: slug,
        user_ip: userIp,
        user_agent: userAgent,
        referrer: referrer,
      })

    if (clickError) throw new Error(clickError.message)
  }).catch(err => {
    logError(err, { page: '/go/' + slug, action: 'click_insert' })
  })

  logAffiliateEvent('redirect_success', slug)
  return NextResponse.redirect(link.target_url, 302)
}

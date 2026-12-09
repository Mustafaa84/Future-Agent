import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase'

// Rate limiting backed by a shared store.
//
// The previous version counted requests in a module-level Map. That is not a
// limit: every serverless instance keeps its own counter, so a burst spread
// over instances is never counted, and a cold start forgets everything.
//
// Counters now live in the rate_limit_hits table and are incremented by the
// rate_limit_hit() function in a single atomic upsert, so all instances share
// one count. Expired rows are swept by the same function whenever a new window
// opens, and the table is closed to the public database roles.

export interface RateLimitConfig {
  maxRequests: number
  windowMs: number
}

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetAt: Date
  /** 'shared' when the shared counter answered, 'unavailable' when it failed open. */
  store: 'shared' | 'unavailable'
}

export const RateLimitPresets = {
  STRICT: { maxRequests: 5, windowMs: 60000 },
  MODERATE: { maxRequests: 10, windowMs: 60000 },
  CONTACT_FORM: { maxRequests: 3, windowMs: 300000 },
  SUBSCRIBE: { maxRequests: 5, windowMs: 3600000 },
  ANALYTICS: { maxRequests: 100, windowMs: 60000 },
} as const

/**
 * The client address as the platform reports it.
 *
 * On Vercel the edge network sets x-real-ip and x-forwarded-for itself and
 * replaces whatever the caller sent, so the value here is the connection's
 * address rather than a header a script can choose.
 */
export function getClientIp(request: NextRequest): string {
  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp

  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const hops = forwarded.split(',').map((hop) => hop.trim()).filter(Boolean)
    if (hops.length > 0) return hops[0]
  }

  return 'unknown'
}

/**
 * Count one request against a bucket and report whether it may proceed.
 *
 * If the shared store cannot be reached the request is allowed and the failure
 * is logged: a broken counter should not take the site down, but it should be
 * visible in the logs rather than silently skipped.
 */
export async function checkRateLimit(
  bucket: string,
  request: NextRequest,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const identifier = getClientIp(request)
  const limit = config.maxRequests
  const now = Date.now()

  try {
    const supabase = createAdminClient()
    const { data, error } = await supabase.rpc('rate_limit_hit', {
      p_bucket: bucket,
      p_identifier: identifier,
      p_window_seconds: Math.max(1, Math.round(config.windowMs / 1000)),
      p_max: limit,
    })

    if (error) throw error

    const row = Array.isArray(data) ? data[0] : data
    if (!row) throw new Error('rate_limit_hit returned no row')

    return {
      allowed: Boolean(row.allowed),
      limit,
      remaining: Number(row.remaining ?? 0),
      resetAt: row.reset_at ? new Date(row.reset_at) : new Date(now + config.windowMs),
      store: 'shared',
    }
  } catch (error) {
    console.error('[RATE_LIMIT][STORE_UNAVAILABLE] allowing request', {
      bucket,
      message: error instanceof Error ? error.message : String(error),
    })
    return {
      allowed: true,
      limit,
      remaining: limit,
      resetAt: new Date(now + config.windowMs),
      store: 'unavailable',
    }
  }
}

function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const retryAfter = Math.max(0, Math.ceil((result.resetAt.getTime() - Date.now()) / 1000))
  return {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(Math.max(0, result.remaining)),
    'X-RateLimit-Reset': result.resetAt.toISOString(),
    'Retry-After': String(retryAfter),
  }
}

/** The 429 a limited caller receives. */
export function tooManyRequests(result: RateLimitResult): NextResponse {
  return NextResponse.json(
    {
      error: 'Too many requests. Please try again later.',
      retryAfter: Math.max(0, Math.ceil((result.resetAt.getTime() - Date.now()) / 1000)),
    },
    { status: 429, headers: rateLimitHeaders(result) }
  )
}

/** Copy the caller's remaining budget onto a successful response. */
export function withRateLimitHeaders(
  response: NextResponse,
  result: RateLimitResult
): NextResponse {
  const headers = rateLimitHeaders(result)
  headers['Retry-After'] = ''
  for (const [name, value] of Object.entries(headers)) {
    if (value) response.headers.set(name, value)
  }
  return response
}

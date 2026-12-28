'use server'

import { createAdminClient } from '@/lib/supabase'
import { revalidatePath } from 'next/cache'
import { sanitizeHtml } from '@/lib/sanitize'
import { requireAdmin } from '@/lib/admin-action-guard'
import { credentialMessage, formFields } from '@/lib/content-guard'
import { readingDateReport } from '@/lib/reading-dates.mjs'

interface BlogPostInsertData {
  slug: string
  title: string
  excerpt: string
  content: string
  featured_image: string | null
  category: string
  category_slug: string
  category_name: string
  author: string
  published: boolean
  published_date: string | null
  meta_title: string
  meta_description: string
  tags: string[]
  reading_time: number
  featured: boolean
  created_at: string
  updated_at: string
}

interface BlogPostUpdateData {
  slug: string
  title: string
  excerpt: string
  content: string
  featured_image: string | null
  category: string
  category_slug: string
  category_name: string
  author: string
  published: boolean
  published_date: string | null
  meta_title: string
  meta_description: string
  tags: string[]
  reading_time: number
  updated_at: string
}

interface ActionResponse<T = unknown> {
  success: boolean
  error?: string
  data?: T
}



// Helper: Generate slug from title
function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim()
}

// Helper: Generate excerpt from content
function generateExcerpt(content: string, maxLength: number = 160): string {
  const plainText = content
    .replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gm, '') // Remove script tags & content
    .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gm, '')   // Remove style tags & content
    .replace(/<[^>]*>/g, '')                               // Remove remaining tags
    .replace(/\s+/g, ' ')                                  // Collapse whitespace
    .trim()

  if (plainText.length <= maxLength) return plainText
  return plainText.substring(0, maxLength).trim() + '...'
}

// SERVER ACTION: Create new blog post
export async function createBlogPost(
  formData: FormData
): Promise<ActionResponse<BlogPostInsertData>> {
    await requireAdmin()
  try {
    const supabase = createAdminClient()

    // Extract form data (matching YOUR schema)
    const title = formData.get('title') as string
    const slug = (formData.get('slug') as string) || generateSlug(title)
    const rawContent = formData.get('content') as string
    const content = sanitizeHtml(rawContent) // ✅ sanitized HTML

    const author = formData.get('author') as string
    const category = formData.get('category') as string
    const category_slug = formData.get('category_slug') as string
    const tagsString = formData.get('tags') as string
    const tags = tagsString
      ? tagsString.split(',').map((t) => t.trim())
      : []
    const featured_image = formData.get('featured_image') as string

    const status = formData.get('status') as string
    const scheduled_at = formData.get('scheduled_at') as string

    let published = false
    let published_date: string | null = null

    if (status === 'draft') {
      published = false
      published_date = null
    } else if (status === 'published') {
      published = true
      published_date = scheduled_at
        ? new Date(scheduled_at).toISOString()
        : new Date().toISOString()
    } else if (status === 'scheduled') {
      published = true
      published_date = scheduled_at
        ? new Date(scheduled_at).toISOString()
        : null
    }

    const meta_title = (formData.get('meta_title') as string) || title
    const meta_description =
      (formData.get('meta_description') as string) ||
      generateExcerpt(content)

    // ✅ Respect manual input, ONLY auto-calculate if empty
    let reading_time = 5
    const readingTimeInput = formData.get('reading_time') as string

    if (readingTimeInput && readingTimeInput.trim() !== '') {
      reading_time = parseInt(readingTimeInput, 10) || 5
    } else if (content) {
      reading_time = Math.max(3, Math.round(content.length / 1200))
    }

    // Auto-generate excerpt
    const excerpt =
      (formData.get('excerpt') as string) || generateExcerpt(content)

    // A published post is public the moment it saves, and content goes straight
    // to the database: no commit, no diff, nothing a repository guard can see.
    // This is the gate that catches a key pasted into a walkthrough; the build
    // re-checks published content in scripts/check-content-secrets.mjs.
    if (published) {
      const blocked = credentialMessage(formFields(formData), 'this post')
      if (blocked) return { success: false, error: blocked }
    }

    // The meta description and the article both claim a reading date. Until now
    // nothing compared them: on 28 December four published pages carried a meta
    // naming an earlier pass than the body. Same rule as the sweep script; see
    // src/lib/reading-dates.mjs.
    if (published) {
      const readingIssue = readingDateReport({ content, metaDescription: meta_description }).message
      if (readingIssue) return { success: false, error: readingIssue }
    }


    // Check if slug already exists
    const { data: existingPost } = await supabase
      .from('blog_posts')
      .select('id')
      .eq('slug', slug)
      .single<{ id: string }>()

    if (existingPost) {
      return {
        success: false,
        error:
          'A post with this slug already exists. Please use a different slug.',
      }
    }

    // Insert blog post (matching YOUR exact schema)
    const { data, error } = await supabase
      .from('blog_posts')
      .insert({
        slug,
        title,
        excerpt,
        content, // ✅ sanitized HTML
        featured_image: featured_image || null,
        category,
        category_slug: category_slug || category.toLowerCase().replace(/[^a-z0-9]/g, '-'),
        category_name: category,
        author: author || 'Admin',
        published,
        published_date, // ✅ FIXED: Now correctly set based on status
        meta_title,
        meta_description,
        tags,
        reading_time,
        featured: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as BlogPostInsertData)
      .select()
      .single<BlogPostInsertData>()

    if (error) {
      console.error('Supabase error:', error)
      return {
        success: false,
        error: error.message,
      }
    }

    // Revalidate ALL blog pages
    revalidatePath('/admin/blog')
    revalidatePath('/blog')
    revalidatePath(`/blog/${slug}`)
    revalidatePath('/blog/[slug]', 'page')
    // The sitemap is a cached route. A post published here was live and linked
    // from /blog while sitemap.xml still listed the old set, so search engines
    // saw it late and the live check called it missing. Revalidate it too.
    revalidatePath('/sitemap.xml')

    return {
      success: true,
      data,
    }
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    console.error('Create blog post error:', err)
    return {
      success: false,
      error: err.message || 'Failed to create blog post',
    }
  }
}

// SERVER ACTION: Update existing blog post
// The "Last updated 23 December 2026" line inside a post is prose. The date in the
// header, in dateModified and in the sitemap all come from blog_posts.updated_at.
// On 26 Dec an admin save that replaced nothing in the body still moved three
// posts' dates forward, and two saves that did change the body left the sentence
// three days behind - so the reader saw a date the crawler disagreed with.
//
// This is the save-time half of scripts/check-last-updated.mjs, which runs over the
// whole table when the sweep runs and cannot stop a save. Keep the two rules in
// step: one day of tolerance, and no date in the future.
const DAY_MS = 24 * 60 * 60 * 1000
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function lastUpdatedSentenceDate(html: string): { raw: string; date: Date } | null {
  const m = html.match(/(?:Last updated|Updated on)\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i)
  if (!m) return null
  const month = MONTH_NAMES.findIndex((name) => name.toLowerCase() === m[2].toLowerCase())
  if (month < 0) return null
  const date = new Date(Date.UTC(Number(m[3]), month, Number(m[1])))
  if (Number.isNaN(date.getTime())) return null
  return { raw: m[0], date }
}

function sentenceStyleDate(date: Date): string {
  return `${date.getUTCDate()} ${MONTH_NAMES[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

export async function updateBlogPost(
  id: string,
  formData: FormData
): Promise<ActionResponse<BlogPostUpdateData>> {
    await requireAdmin()
  try {
    const supabase = createAdminClient()

    // Extract form data (matching YOUR schema)
    const title = formData.get('title') as string
    const slug = (formData.get('slug') as string) || generateSlug(title)
    const rawContent = formData.get('content') as string
    const content = sanitizeHtml(rawContent) // ✅ sanitized HTML

    const author = formData.get('author') as string
    const category = formData.get('category') as string
    const category_slug = formData.get('category_slug') as string
    const tagsString = formData.get('tags') as string
    const tags = tagsString
      ? tagsString.split(',').map((t) => t.trim())
      : []
    const featured_image = formData.get('featured_image') as string

    const status = formData.get('status') as string
    const scheduled_at = formData.get('scheduled_at') as string

    let published = false
    let published_date: string | null = null

    if (status === 'draft') {
      published = false
      published_date = null
    } else if (status === 'published') {
      published = true
      // If we are updating, we ideally preserve the original publish date 
      // unless a new scheduled_at is provided.
      const { data: current } = await supabase
        .from('blog_posts')
        .select('published_date')
        .eq('id', id)
        .single()

      published_date = scheduled_at
        ? new Date(scheduled_at).toISOString()
        : (current?.published_date || new Date().toISOString())
    } else if (status === 'scheduled') {
      published = true
      published_date = scheduled_at
        ? new Date(scheduled_at).toISOString()
        : new Date().toISOString() // Should not happen with validation but safer
    }

    const meta_title = (formData.get('meta_title') as string) || title
    const meta_description =
      (formData.get('meta_description') as string) ||
      generateExcerpt(content)

    // ✅ Respect manual input, ONLY auto-calculate if empty
    let reading_time = 5
    const readingTimeInput = formData.get('reading_time') as string

    if (readingTimeInput && readingTimeInput.trim() !== '') {
      reading_time = parseInt(readingTimeInput, 10) || 5
    } else if (content) {
      reading_time = Math.max(3, Math.round(content.length / 1200))
    }

    // Check if slug already exists (excluding current post)
    const { data: existingPost } = await supabase
      .from('blog_posts')
      .select('id')
      .eq('slug', slug)
      .neq('id', id)
      .maybeSingle<{ id: string }>()

    if (existingPost && existingPost.id !== id) {
      return {
        success: false,
        error:
          'A post with this slug already exists. Please use a different slug.',
      }
    }

    const excerpt =
      (formData.get('excerpt') as string) || generateExcerpt(content)

    // Same gate as create: an update that publishes must not put a credential
    // on the site. See src/lib/content-guard.ts.
    if (published) {
      const blocked = credentialMessage(formFields(formData), 'this post')
      if (blocked) return { success: false, error: blocked }
    }

    // The meta description and the article both claim a reading date. Until now
    // nothing compared them: on 28 December four published pages carried a meta
    // naming an earlier pass than the body. Same rule as the sweep script; see
    // src/lib/reading-dates.mjs.
    if (published) {
      const readingIssue = readingDateReport({ content, metaDescription: meta_description }).message
      if (readingIssue) return { success: false, error: readingIssue }
    }


    // A save is not a content change. updated_at drives the header date,
    // dateModified and the sitemap lastmod, so it only moves when the body does.
    const { data: stored } = await supabase
      .from('blog_posts')
      .select('content, updated_at')
      .eq('id', id)
      .single<{ content: string | null; updated_at: string | null }>()

    const contentChanged = (stored?.content ?? '') !== content
    const now = new Date()

    if (contentChanged) {
      const sentence = lastUpdatedSentenceDate(content)
      // Compare the sentence with the page's own last recorded change, not with
      // today: an honest fix ("the body changed on the 26th, so write the 26th")
      // is made the next morning and must not be refused for being a day old.
      // What this refuses is a line that was ALREADY behind the page before this
      // save: that is the defect - 23 December left standing while the row said 26.
      const previous = stored?.updated_at ? new Date(stored.updated_at) : null
      const behind = sentence && previous && previous.getTime() - sentence.date.getTime() > DAY_MS
      const ahead = sentence && sentence.date.getTime() - now.getTime() > DAY_MS
      if (sentence && (behind || ahead)) {
        return {
          success: false,
          error:
            `Nothing was saved. The article's own line says "${sentence.raw}"` +
            (behind && previous ? `, but this page last changed on ${sentenceStyleDate(previous)}` : '') +
            `. Change that line inside the article to the date the content last changed, ` +
            `then save again: the date the reader sees and the date we give search ` +
            `engines have to agree.`,
        }
      }
    }

    // Update blog post (matching YOUR exact schema)
    const { data, error } = await supabase
      .from('blog_posts')
      .update({
        slug,
        title,
        excerpt,
        content, // ✅ sanitized HTML
        featured_image: featured_image || null,
        category,
        category_slug: category_slug || category.toLowerCase().replace(/[^a-z0-9]/g, '-'),
        category_name: category,
        author: author || 'Admin',
        published,
        published_date, // ✅ FIXED: Now correctly set based on status
        meta_title,
        meta_description,
        tags,
        reading_time,
        // kept when the body did not change; see the gate above
        updated_at: contentChanged ? now.toISOString() : (stored?.updated_at ?? now.toISOString()),
      } as BlogPostUpdateData)
      .eq('id', id)
      .select()
      .single<BlogPostUpdateData>()

    if (error) {
      console.error('Supabase error:', error)
      return {
        success: false,
        error: error.message,
      }
    }

    // Revalidate ALL blog pages
    revalidatePath('/admin/blog')
    revalidatePath('/blog')
    revalidatePath(`/blog/${slug}`)
    revalidatePath('/blog/[slug]', 'page')
    // The sitemap is a cached route. A post published here was live and linked
    // from /blog while sitemap.xml still listed the old set, so search engines
    // saw it late and the live check called it missing. Revalidate it too.
    revalidatePath('/sitemap.xml')

    return {
      success: true,
      data,
    }
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    console.error('Update blog post error:', err)
    return {
      success: false,
      error: err.message || 'Failed to update blog post',
    }
  }
}


import { NextRequest, NextResponse } from 'next/server'
import { supabase, createAdminClient } from '@/lib/supabase'
import { applyRateLimit, RateLimitPresets, addRateLimitHeaders } from '@/lib/rate-limit'

// Basic tag stripper since we are only allowing plain text (no tags)
// This avoids heavy dependencies like jsdom which crash in the Vercel runtime
function stripTags(html: string): string {
  if (!html) return ''
  return html
    .replace(/<[^>]*>?/gm, '') // Remove HTML tags
    .replace(/&[^;]+;/g, '')   // Remove HTML entities
    .trim()
}
interface CommentRequestBody {
  post_id?: string
  tool_id?: string
  author_name: string
  author_email?: string
  content: string
  rating?: number
}

// GET - Fetch comments for a post or tool
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const postId = searchParams.get('post_id')
    const toolId = searchParams.get('tool_id')

    if (!postId && !toolId) {
      return NextResponse.json(
        { error: 'post_id or tool_id is required' },
        { status: 400 }
      )
    }

    const tableName = toolId ? 'tool_comments' : 'blog_comments'
    const idField = toolId ? 'tool_id' : 'post_id'
    const idValue = toolId || postId

    // Public columns only. The reviewer's email is never sent to the browser,
    // and the public database role has no read grant on it either.
    const { data: comments, error } = await supabase
      .from(tableName)
      .select('id, author_name, comment_text, rating, created_at')
      .eq(idField, idValue)
      .eq('approved', true) // Only show approved
      .order('created_at', { ascending: false })

    if (error) throw error

    return NextResponse.json({ comments })
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    console.error('Fetch comments error:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to fetch comments' },
      { status: 500 }
    )
  }
}

// POST - Submit a new comment
export async function POST(request: NextRequest) {
  try {
    // ✅ SECURITY: Apply rate limiting - 10 requests per minute
    const rateLimitResponse = applyRateLimit(request, RateLimitPresets.MODERATE);
    if (rateLimitResponse) {
      return rateLimitResponse; // Return 429 if rate limited
    }

    let body: CommentRequestBody;
    try {
      body = await request.json();
    } catch (e) {
      console.error('JSON Parse Error:', e);
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const adminAuthClient = createAdminClient()

    const tableName = body.tool_id ? 'tool_comments' : 'blog_comments'
    const idField = body.tool_id ? 'tool_id' : 'post_id'
    const idValue = body.tool_id || body.post_id
    const parentTable = body.tool_id ? 'ai_tools' : 'blog_posts'

    // Validate required fields
    if (!idValue || !body.author_name || !body.content) {
      return NextResponse.json(
        { error: 'ID (post/tool), author_name, and content are required' },
        { status: 400 }
      )
    }

    // Basic validation
    if (body.author_name.trim().length < 2) {
      return NextResponse.json(
        { error: 'Name must be at least 2 characters' },
        { status: 400 }
      )
    }

    if (body.content.trim().length < 3) {
      return NextResponse.json(
        { error: 'Comment must be at least 3 characters' },
        { status: 400 }
      )
    }

    if (body.content.trim().length > 2000) {
      return NextResponse.json(
        { error: 'Comment must be less than 2000 characters' },
        { status: 400 }
      )
    }

    // Verify parent exists first
    const { data: parentExists, error: parentError } = await adminAuthClient
      .from(parentTable)
      .select('id')
      .eq('id', idValue)
      .maybeSingle()

    if (parentError) {
      console.error('Parent Verification Error:', parentError);
      return NextResponse.json({ error: 'Failed to verify item existence' }, { status: 500 });
    }

    if (!parentExists) {
      return NextResponse.json(
        { error: `${parentTable} item not found. Cannot comment on non-existent item.` },
        { status: 404 }
      )
    }

    // Sanitize all user inputs using the lightweight tag stripper
    const sanitizedName = stripTags(body.author_name)
    const sanitizedEmail = body.author_email ? stripTags(body.author_email) : null
    const sanitizedContent = stripTags(body.content)

    const insertData: any = {
      [idField]: idValue,
      author_name: sanitizedName,
      author_email: sanitizedEmail,
      comment_text: sanitizedContent,
      approved: false,
      created_at: new Date().toISOString(),
    };

    // A tool review has to carry the rating the visitor actually picked:
    // tool_comments.rating has no default, and filling in a 5 would put stars on
    // the page that nobody gave. Blog comments may legitimately have no rating,
    // so there we store only a valid one instead of inventing a 5.
    if (body.tool_id) {
      const rating = Number(body.rating)
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return NextResponse.json(
          { error: 'A rating from 1 to 5 stars is required' },
          { status: 400 }
        )
      }
      insertData.rating = rating
    } else if (body.rating !== undefined && body.rating !== null) {
      const rating = Number(body.rating)
      if (Number.isInteger(rating) && rating >= 1 && rating <= 5) {
        insertData.rating = rating
      }
    }

    const { data, error } = await adminAuthClient
      .from(tableName)
      .insert(insertData)
      .select()
      .limit(1)

    if (error) {
      console.error('Supabase Insert Error:', error)
      return NextResponse.json({ error: error.message || 'Database error' }, { status: 500 });
    }

    if (!data || data.length === 0) {
      return NextResponse.json({ error: 'No data returned after insert' }, { status: 500 });
    }

    // ✅ Add rate limit headers to response
    const response = NextResponse.json({ success: true, comment: data[0] });
    return addRateLimitHeaders(response, request, RateLimitPresets.MODERATE);
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    console.error('Create comment error:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to create comment' },
      { status: 500 }
    )
  }
}

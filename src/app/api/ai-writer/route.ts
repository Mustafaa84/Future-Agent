import { NextRequest, NextResponse } from 'next/server'
import { isAdminUser } from '@/lib/admin-access'

export const maxDuration = 60 // 60 second timeout for Gemini calls

const N8N_WEBHOOK = 'https://future-agent.app.n8n.cloud/webhook/seo-blog-writer'

export async function POST(request: NextRequest) {
  try {
    // Admin only. This endpoint triggers a paid generation run, so being signed
    // in is not enough and an anonymous caller is refused before anything is
    // sent to the workflow.
    const { createServerClient } = await import('@/lib/supabase')
    const supabase = createServerClient()
    const { data: { session }, error: authError } = await supabase.auth.getSession()

    if (authError || !session || !session.user || !isAdminUser(session.user)) {
      return NextResponse.json(
        { error: 'Unauthorized: Admin authentication required' },
        { status: 401 }
      )
    }

    const body = await request.json()

    const response = await fetch(N8N_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000), // 2 min timeout
    })

    if (!response.ok) {
      return NextResponse.json(
        { error: `n8n returned ${response.status}` },
        { status: 500 }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)

  } catch (err: any) {
    console.error('AI Writer proxy error:', err)
    return NextResponse.json(
      { error: err.message || 'Failed to reach n8n webhook' },
      { status: 500 }
    )
  }
}

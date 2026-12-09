import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient, createServerClient } from '@/lib/supabase'
import { isAdminUser } from '@/lib/admin-access'
import { ADMIN_TOKEN_COOKIE } from '@/lib/admin-cookie'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// The health check reports on the database with the service-role client, so it
// is owner-only. Before this, anyone could read the raw Postgres error text and
// the build's version string from it.
async function isOwner(request: NextRequest): Promise<boolean> {
    const authorization = request.headers.get('authorization') || ''
    let token = authorization.toLowerCase().startsWith('bearer ')
        ? authorization.slice(7).trim()
        : ''
    if (!token) {
        token = request.cookies.get(ADMIN_TOKEN_COOKIE)?.value || ''
    }
    if (!token) return false

    const supabase = createServerClient()
    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data?.user) return false
    return isAdminUser(data.user)
}

export async function GET(request: NextRequest) {
    if (!(await isOwner(request))) {
        return NextResponse.json(
            { error: 'Unauthorized' },
            { status: 401, headers: { 'Cache-Control': 'no-store' } }
        )
    }

    const startTime = Date.now()
    const supabase = createAdminClient()

    let databaseOk = false
    let databaseError: string | undefined
    let responseTimeMs = 0

    try {
        const dbStart = Date.now()
        const { error } = await supabase
            .from('categories')
            .select('*', { count: 'exact', head: true })
        responseTimeMs = Date.now() - dbStart

        if (error) {
            databaseError = error.message
        } else {
            databaseOk = true
        }
    } catch (error) {
        databaseError = error instanceof Error ? error.message : 'Database check failed'
        responseTimeMs = Date.now() - startTime
    }

    return NextResponse.json(
        {
            status: databaseOk ? 'healthy' : 'unhealthy',
            timestamp: new Date().toISOString(),
            checks: {
                database: {
                    status: databaseOk ? 'ok' : 'error',
                    responseTimeMs,
                    ...(databaseError ? { error: databaseError } : {}),
                },
            },
        },
        {
            status: databaseOk ? 200 : 503,
            headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
        }
    )
}

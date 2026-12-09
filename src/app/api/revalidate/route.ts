import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { verifyAdminRequest } from '@/lib/verify-admin-request'

export async function GET(request: NextRequest) {
    const path = request.nextUrl.searchParams.get('path')
    const token = request.nextUrl.searchParams.get('token')

    // Check for secret token to prevent unauthorized revalidation
    if (token !== process.env.REVALIDATION_TOKEN) {
        return NextResponse.json({ message: 'Invalid token' }, { status: 401 })
    }

    if (path) {
        revalidatePath(path)
        return NextResponse.json({ revalidated: true, now: Date.now() })
    }

    return NextResponse.json({
        revalidated: false,
        now: Date.now(),
        message: 'Missing path to revalidate',
    })
}

// POST - the admin area calls this with the owner's own session token after a
// moderation action, so an approved review shows up on the page immediately
// instead of waiting for the hourly revalidate.
export async function POST(request: NextRequest) {
    if (!(await verifyAdminRequest(request))) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    let body: { paths?: unknown } = {}
    try {
        body = await request.json()
    } catch {
        return NextResponse.json(
            { revalidated: false, message: 'Invalid JSON body' },
            { status: 400 }
        )
    }

    const paths = Array.isArray(body.paths)
        ? body.paths.filter((path): path is string => typeof path === 'string' && path.startsWith('/'))
        : []

    if (paths.length === 0) {
        return NextResponse.json(
            { revalidated: false, message: 'Missing paths to revalidate' },
            { status: 400 }
        )
    }

    for (const path of paths) {
        revalidatePath(path)
    }

    return NextResponse.json({ revalidated: true, paths, now: Date.now() })
}

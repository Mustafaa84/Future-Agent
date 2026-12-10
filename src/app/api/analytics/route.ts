import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { createHash } from 'crypto';
import { checkRateLimit, RateLimitPresets, tooManyRequests, withRateLimitHeaders, getClientIp } from '@/lib/rate-limit';

/**
 * The visitor's address, not the proxy's.
 *
 * The site sits behind Cloudflare, so x-real-ip is the Cloudflare edge and every
 * hashed visitor collapsed into a handful of edge addresses. CF-Connecting-IP is
 * the client. Same fix the /go/ route got.
 */
function visitorIp(request: NextRequest): string {
    const cf = request.headers.get('cf-connecting-ip')?.trim();
    if (cf) return cf;
    return getClientIp(request);
}

/**
 * Hash IP address for privacy compliance (GDPR)
 * Uses SHA-256 to create a consistent but non-reversible hash
 */
function hashIP(ip: string): string {
    if (!ip || ip === 'unknown') return 'unknown';
    return createHash('sha256').update(ip).digest('hex');
}

export async function POST(request: NextRequest) {
    try {
        // ✅ SECURITY: Shared rate limit - 100 requests per minute per client IP
        const limit = await checkRateLimit('analytics', request, RateLimitPresets.ANALYTICS);
        if (!limit.allowed) {
            return tooManyRequests(limit);
        }

        const { path, referrer } = await request.json();
        const userAgent = request.headers.get('user-agent');

        // ✅ GDPR Compliant: Hash IP address instead of storing raw IP
        const rawIP = visitorIp(request);
        const hashedIP = hashIP(rawIP);

        const { error } = await supabase.from('page_views').insert({
            path,
            referrer: referrer || null,
            user_agent: userAgent,
            ip_hash: hashedIP // ✅ Now stores hashed IP
        });

        if (error) throw error;

        return withRateLimitHeaders(NextResponse.json({ success: true }), limit);
    } catch (error) {
        console.error('Analytics Error:', error);
        return NextResponse.json({ error: 'Failed to record view' }, { status: 500 });
    }
}

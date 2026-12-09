import { createAdminClient } from '@/lib/supabase'
import { NextRequest, NextResponse } from 'next/server'
import { applyRateLimit, RateLimitPresets, addRateLimitHeaders } from '@/lib/rate-limit'

export async function POST(request: NextRequest) {
    try {
        // ✅ SECURITY: Apply rate limiting - 5 requests per hour
        const rateLimitResponse = applyRateLimit(request, RateLimitPresets.SUBSCRIBE);
        if (rateLimitResponse) {
            return rateLimitResponse; // Return 429 if rate limited
        }

        // quizData is accepted for compatibility with /quiz but there is no
        // column to store it in (see the note above).
        const { email, source } = await request.json()

        // ✅ Strengthened email validation with comprehensive regex
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!email || typeof email !== 'string') {
            return NextResponse.json({ error: 'Email is required' }, { status: 400 })
        }

        if (!emailRegex.test(email)) {
            return NextResponse.json({ error: 'Invalid email address format' }, { status: 400 })
        }

        // Use Admin Client to bypass RLS for public subscriptions
        const supabase = createAdminClient()

        // 1. Database Subscription (Primary System of Record)
        // The live table is public.email_subscribers. This route used to write to
        // newsletter_subscribers, which does not exist in the database, and the
        // failure was swallowed, so no signup was ever recorded here.
        // A database failure is logged loudly but never blocks the MailerLite
        // call below, because MailerLite is what actually reaches the subscriber.
        // Note: email_subscribers has no meta/jsonb column, so the quiz answers
        // sent by /quiz are not persisted anywhere. Add a column if we want them.
        const { data: existing, error: lookupError } = await supabase
            .from('email_subscribers')
            .select('id')
            .eq('email', email)
            .maybeSingle()

        if (lookupError) {
            console.error(
                '[SUBSCRIBE][DB_LOOKUP_FAILED] email_subscribers lookup failed',
                {
                    code: lookupError.code,
                    message: lookupError.message,
                    details: lookupError.details,
                    hint: lookupError.hint,
                    email,
                }
            )
        }

        let dbWrite: 'created' | 'skipped_existing' | 'failed' = 'skipped_existing'
        // What actually happened, so the caller does not report success for a
        // signup that was recorded nowhere.
        let mailerlite: 'ok' | 'failed' | 'skipped' = 'skipped'
        let subscriberRowId: string | null = existing?.id ?? null

        if (existing) {
            dbWrite = 'skipped_existing'
        } else {
            const { data: inserted, error: insertError } = await supabase
                .from('email_subscribers')
                .insert({
                    email,
                    source: source || 'website',
                    created_at: new Date().toISOString(),
                })
                .select('id')
                .maybeSingle()

            if (insertError) {
                dbWrite = 'failed'
                console.error(
                    '[SUBSCRIBE][DB_WRITE_FAILED] email_subscribers insert failed',
                    {
                        code: insertError.code,
                        message: insertError.message,
                        details: insertError.details,
                        hint: insertError.hint,
                        email,
                    }
                )
            } else {
                dbWrite = 'created'
                subscriberRowId = inserted?.id ?? null
            }
        }

        // 2. MailerLite Integration
        const MAILERLITE_API_KEY = process.env.MAILERLITE_API_KEY
        const MAILERLITE_GROUP_ID = process.env.MAILERLITE_GROUP_ID

        if (MAILERLITE_API_KEY) {
            try {
                const mlResponse = await fetch('https://connect.mailerlite.com/api/subscribers', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${MAILERLITE_API_KEY}`,
                        'Accept': 'application/json',
                    },
                    body: JSON.stringify({
                        email,
                        groups: MAILERLITE_GROUP_ID ? [MAILERLITE_GROUP_ID] : [],
                        fields: {
                            source: source || 'website',
                        }
                    })
                })

                if (!mlResponse.ok) {
                    mailerlite = 'failed'
                    const errorText = await mlResponse.text()
                    console.error(
                        '[SUBSCRIBE][MAILERLITE_FAILED] MailerLite rejected the subscriber',
                        { status: mlResponse.status, body: errorText.slice(0, 500), email }
                    )
                } else {
                    mailerlite = 'ok'
                }

                if (mlResponse.ok && subscriberRowId) {
                    // Keep the two systems linked when MailerLite hands back its id.
                    const mlBody = await mlResponse.json().catch(() => null)
                    const mlId = mlBody?.data?.id
                    if (mlId) {
                        const { error: linkError } = await supabase
                            .from('email_subscribers')
                            .update({
                                mailerlite_subscriber_id: String(mlId),
                                updated_at: new Date().toISOString(),
                            })
                            .eq('id', subscriberRowId)

                        if (linkError) {
                            console.error(
                                '[SUBSCRIBE][DB_LINK_FAILED] could not store mailerlite_subscriber_id',
                                { code: linkError.code, message: linkError.message, email }
                            )
                        }
                    }
                }
            } catch (mlError) {
                mailerlite = 'failed'
                console.error('MailerLite Exception:', mlError)
            }
        }

        // ✅ Add rate limit headers to response
        const recorded = dbWrite !== 'failed' || mailerlite === 'ok'
        const response = NextResponse.json({ success: recorded, dbWrite, mailerlite, recorded });
        return addRateLimitHeaders(response, request, RateLimitPresets.SUBSCRIBE);

    } catch (e) {
        console.error('API Error:', e)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
}

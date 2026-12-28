import { NextResponse } from 'next/server'
import { LICENCE, LICENCE_URL, getMonth } from '@/lib/price-index'

/**
 * The month as a JSON file, with the licence and the as-of date inside it.
 *
 * The file is what travels: someone will download it, keep it, and quote it a
 * year from now when the page is gone from their tabs. So the terms and the date
 * live in the payload, not only in the page that served it.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ month: string }> }) {
  const { month } = await params
  const data = getMonth(month)
  if (!data) return NextResponse.json({ error: 'no such month' }, { status: 404 })

  const payload = {
    licence: LICENCE,
    licenceUrl: LICENCE_URL,
    attribution:
      `Future Agent, AI tool pricing index, ${data.month}, as of ${data.asOf}. ` +
      `https://futureagent.net/ai-tool-pricing-index/${data.month} (${LICENCE})`,
    month: data.month,
    asOf: data.asOf,
    rows: data.rows,
  }

  return new NextResponse(JSON.stringify(payload, null, 2) + '\n', {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="futureagent-pricing-${data.month}.json"`,
      'cache-control': 'public, max-age=3600, s-maxage=86400',
    },
  })
}

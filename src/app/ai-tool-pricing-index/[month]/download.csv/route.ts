import { NextResponse } from 'next/server'
import { LICENCE, LICENCE_URL, getMonth } from '@/lib/price-index'

/**
 * The month as a CSV a spreadsheet can open.
 *
 * Two columns carry the licence and the as-of date on every row, for the same
 * reason the JSON carries them in the payload: the file travels, and a table
 * pasted out of it should still say what it is and how old it is.
 */
const COLUMNS = [
  'vendor',
  'plan',
  'billingPeriod',
  'currencyView',
  'headlinePrice',
  'annualMonthlyPrice',
  'unit',
  'unitSize',
  'unitDefinition',
  'overage',
  'effectiveWorkload',
  'effectivePrice',
  'effectiveBasis',
  'planThatCovers',
  'freeTierSize',
  'sourceUrl',
  'readOn',
  'notes',
  'licence',
  'asOf',
] as const

function cell(value: unknown): string {
  if (value === null || value === undefined) return ''
  const s = String(value)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function GET(_request: Request, { params }: { params: Promise<{ month: string }> }) {
  const { month } = await params
  const data = getMonth(month)
  if (!data) return NextResponse.json({ error: 'no such month' }, { status: 404 })

  const lines = [COLUMNS.join(',')]
  for (const row of data.rows) {
    lines.push(
      [
        row.vendor,
        row.plan,
        row.billingPeriod,
        row.currencyView,
        row.headlinePrice,
        row.annualMonthlyPrice,
        row.unit,
        row.unitSize,
        row.unitDefinition,
        row.overage,
        row.effectivePrice.workload,
        row.effectivePrice.amount,
        row.effectivePrice.basis,
        row.effectivePrice.planThatCovers || '',
        row.freeTier.size,
        row.sourceUrl,
        row.readOn,
        row.notes || '',
        `${LICENCE} (${LICENCE_URL})`,
        data.asOf,
      ]
        .map(cell)
        .join(',')
    )
  }

  return new NextResponse(lines.join('\n') + '\n', {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="futureagent-pricing-${data.month}.csv"`,
      'cache-control': 'public, max-age=3600, s-maxage=86400',
    },
  })
}

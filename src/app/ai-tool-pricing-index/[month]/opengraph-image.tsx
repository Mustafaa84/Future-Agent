import { ImageResponse } from 'next/og'
import { getMonth, humanDate, monthLabel } from '@/lib/price-index'

/**
 * A month-stamped share card for a frozen entry.
 *
 * The hub and the month page share the site default image, so a shared link to
 * either looked identical in a chat preview. A dated figure should look dated:
 * this card says which month, which as-of date, and how many plans, so a reader
 * seeing it in a chat knows they are being shown a snapshot rather than an
 * article that might have moved.
 */
export const alt = 'Future Agent AI tool pricing index, a frozen monthly snapshot'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function OpengraphImage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params
  const data = getMonth(month)
  const label = data ? monthLabel(data.month) : month
  const asOf = data ? humanDate(data.asOf) : ''
  const plans = data ? data.rows.length : 0
  const vendors = data ? new Set(data.rows.map((r) => r.vendor)).size : 0

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#020617',
          padding: '72px',
          color: '#e2e8f0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ width: 18, height: 18, borderRadius: 4, background: '#38bdf8' }} />
          <div style={{ fontSize: 30, fontWeight: 700, color: '#f8fafc' }}>Future Agent</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 26, letterSpacing: 4, textTransform: 'uppercase', color: '#7dd3fc' }}>
            AI tool pricing index
          </div>
          <div style={{ fontSize: 88, fontWeight: 800, color: '#ffffff', lineHeight: 1.05, marginTop: 12 }}>
            {label}
          </div>
          <div style={{ fontSize: 34, color: '#94a3b8', marginTop: 18 }}>
            {`${plans} plans · ${vendors} vendors · as of ${asOf}`}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div style={{ fontSize: 26, color: '#64748b' }}>futureagent.net/ai-tool-pricing-index</div>
          <div
            style={{
              fontSize: 24,
              color: '#86efac',
              border: '2px solid #166534',
              borderRadius: 999,
              padding: '8px 20px',
            }}
          >
            Frozen entry · CC BY 4.0
          </div>
        </div>
      </div>
    ),
    { ...size }
  )
}

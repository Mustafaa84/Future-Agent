'use client'

import { useMemo, useState } from 'react'
import { N8N_CLOUD, costFor, type Plan, type Result } from './rates'

type Props = {
  /** Make and Zapier plans, handed over from the site's price index. */
  makePlans: Plan[]
  zapierPlans: Plan[]
  indexMonth: string
  indexReadOn: string
}

function money(amount: number, currency: string): string {
  const symbol = currency === 'EUR' ? '€' : '$'
  const rounded = amount < 10 ? Math.round(amount * 100) / 100 : Math.round(amount)
  return `${symbol}${rounded.toLocaleString('en-US')}`
}

// The citation line is the evidence for the rate and must keep going to the
// vendor's own page, labelled with that page's URL and read date. The call to
// action is a separate link through the tracked /go/ route, and it says where
// that link actually goes rather than promising a price: /go/make-com and
// /go/zapier land on sign-up pages, /go/n8n on n8n.io itself.
function callToAction(vendor: string): string {
  if (/^make\b/i.test(vendor)) return 'Create a Make account'
  if (/^zapier\b/i.test(vendor)) return 'Create a Zapier account'
  if (/^n8n\b/i.test(vendor)) return 'Visit n8n.io'
  return 'Visit the vendor'
}

function Card({ result }: { result: Result }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-bold text-white">{result.vendor}</h3>
        <span className="text-xs uppercase tracking-wide text-slate-500">
          {result.currency === 'EUR' ? 'euros' : 'US dollars'}
        </span>
      </div>
      <p className="mt-3 text-3xl font-black text-white">
        {result.price === null ? 'no recorded rate' : money(result.price, result.currency)}
        {result.price !== null && <span className="text-base font-medium text-slate-400"> /month</span>}
      </p>
      <p className="mt-1 text-sm text-slate-400">
        {result.plan ? `${result.plan} plan` : 'no plan covers this'} &middot; billed {result.billing}
      </p>
      <p className="mt-3 text-sm text-slate-300">
        {result.units.toLocaleString('en-US')} {result.unit} a month on {result.vendor}&apos;s own count
        {!result.covers && result.note ? `. ${result.note}` : ''}
      </p>
      <ol className="mt-3 space-y-1 border-t border-slate-800 pt-3 text-xs text-slate-400">
        {result.working.map((line) => (
          <li key={line}>&middot; {line}</li>
        ))}
      </ol>
      {result.sourceUrl ? (
        <p className="mt-3 text-xs text-slate-500">
          <a className="underline decoration-slate-600 hover:text-slate-300" href={result.sourceUrl} rel="noopener noreferrer" target="_blank">
            {result.sourceUrl.replace(/^https?:\/\//, '')}
          </a>{' '}
          &middot; read {result.readOn}
        </p>
      ) : null}
      {result.goPath ? (
        <p className="mt-2 text-xs">
          <a
            className="font-bold uppercase tracking-widest text-sky-400 underline decoration-sky-500/40 underline-offset-2 hover:text-sky-300"
            href={result.goPath}
            rel="noopener noreferrer"
            target="_blank"
          >
            {callToAction(result.vendor)}
          </a>
        </p>
      ) : null}
    </div>
  )
}

export default function CostCalculator({ makePlans, zapierPlans, indexMonth, indexReadOn }: Props) {
  const [runs, setRuns] = useState(1000)
  const [steps, setSteps] = useState(3)
  const [billing, setBilling] = useState<'annual' | 'monthly'>('annual')

  const results = useMemo(() => {
    const makeUnits = runs * steps
    const zapierUnits = runs * steps
    const n8nUnits = runs
    return [
      costFor(makePlans, makeUnits, billing, [
        `${runs.toLocaleString('en-US')} runs \u00d7 ${steps} steps = ${makeUnits.toLocaleString('en-US')} credits, one credit per module action`,
      ]),
      costFor(zapierPlans, zapierUnits, billing, [
        `${runs.toLocaleString('en-US')} runs \u00d7 ${steps} steps = ${zapierUnits.toLocaleString('en-US')} tasks, one task per successful action, trigger free`,
      ]),
      costFor(N8N_CLOUD, n8nUnits, billing, [
        `${runs.toLocaleString('en-US')} runs = ${n8nUnits.toLocaleString('en-US')} executions, one per run whatever the steps`,
      ]),
    ]
  }, [runs, steps, billing, makePlans, zapierPlans])

  return (
    <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 sm:p-8">
      <div className="grid gap-6 sm:grid-cols-3">
        <label className="block">
          <span className="text-sm font-medium text-slate-300">Runs a month</span>
          <input
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            min={1}
            onChange={(e) => setRuns(Math.max(1, Number(e.target.value) || 1))}
            type="number"
            value={runs}
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-slate-300">Steps in each run</span>
          <input
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            min={1}
            onChange={(e) => setSteps(Math.max(1, Number(e.target.value) || 1))}
            type="number"
            value={steps}
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-slate-300">Billing</span>
          <select
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            onChange={(e) => setBilling(e.target.value === 'monthly' ? 'monthly' : 'annual')}
            value={billing}
          >
            <option value="annual">Annual, paid up front</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {results.map((r) => (
          <Card key={r.vendor} result={r} />
        ))}
      </div>

      <div className="mt-6 space-y-2 text-xs text-slate-500">
        <p>
          Each vendor counts something different, so each column is in that vendor&apos;s own unit: Make counts one
          credit per module action, Zapier one task per successful action with the trigger free, and n8n Cloud one
          execution per workflow run whatever the number of steps. That is why {runs.toLocaleString('en-US')} runs of{' '}
          {steps} steps is {(runs * steps).toLocaleString('en-US')} credits on Make, {(runs * steps).toLocaleString('en-US')} tasks on
          Zapier and {runs.toLocaleString('en-US')} executions on n8n.
        </p>
        <p>
          No total across the three, and no &quot;cheapest&quot; line: n8n Cloud prices in euros and bills annually only,
          and converting currencies would mean using an exchange rate we did not read from a vendor page.
        </p>
        <p>
          Make and Zapier rates come from the site&apos;s{' '}
          <a className="underline decoration-slate-600 hover:text-slate-300" href={`/ai-tool-pricing-index/${indexMonth}`}>
            price index for {indexMonth}
          </a>{' '}
          (read {indexReadOn}). n8n Cloud rates were read from n8n.io/pricing on 2026-12-31. Where a vendor publishes no
          rate for the volume you asked for, this says so instead of inventing one.
        </p>
      </div>
    </div>
  )
}

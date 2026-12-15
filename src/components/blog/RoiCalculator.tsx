// ROI calculator for the automation hub page.
//
// Server component on purpose: the form is a plain GET, the arithmetic runs on
// the server from the query string, and the result is in the first HTML byte.
// A reader with JavaScript off and a crawler get the same answer as everyone
// else. Nothing here recalculates in the browser, names a tool, or carries a
// link to one.

type Search = Record<string, string | string[] | undefined>

type Values = {
  t: number
  m: number
  sc: number
  so: number
  h: number
  s: number
  r: number
}

const EXAMPLE: Values = { t: 4, m: 60, sc: 30, so: 45, h: 40, s: 400, r: 20 }

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
const hours = (n: number) => n.toFixed(1)

function one(search: Search, key: string): string | null {
  const v = search[key]
  const raw = Array.isArray(v) ? v[0] : v
  if (raw === undefined) return null
  const trimmed = String(raw).trim()
  return trimmed === '' ? null : trimmed
}

// Reads the seven fields, clamps nothing silently: an out-of-range value is a
// named note and the example state, because a quietly clamped number would be
// an answer to a question the reader did not ask.
function readValues(search: Search): { values: Values | null; note: string | null } {
  const raw: Record<string, string | null> = {}
  for (const key of ['t', 'm', 'sc', 'so', 'h', 's', 'r']) raw[key] = one(search, key)

  const present = Object.values(raw).some((v) => v !== null)
  if (!present) return { values: null, note: null }

  const names: Record<string, string> = {
    t: 'Tasks a month',
    m: 'Minutes each task takes now',
    sc: 'Minutes you expect to save a task, cautious',
    so: 'Minutes you expect to save a task, optimistic',
    h: 'Your hourly cost',
    s: 'One-off setup cost',
    r: 'Monthly running cost',
  }
  const bounds: Record<string, [number, number]> = {
    t: [1, 50000],
    m: [1, 1440],
    sc: [0, 1440],
    so: [0, 1440],
    h: [0, 500],
    s: [0, 50000],
    r: [0, 5000],
  }

  const num: Record<string, number> = {}
  for (const key of Object.keys(names)) {
    const value = raw[key]
    if (value === null) {
      return { values: null, note: `${names[key]} is missing. Showing the example instead.` }
    }
    const n = Number(value)
    if (!Number.isFinite(n)) {
      return { values: null, note: `${names[key]} is not a number. Showing the example instead.` }
    }
    const [min, max] = bounds[key]
    if (n < min || n > max) {
      return {
        values: null,
        note: `${names[key]} has to be between ${min.toLocaleString('en-US')} and ${max.toLocaleString('en-US')}. Showing the example instead.`,
      }
    }
    num[key] = n
  }

  if (!Number.isInteger(num.t)) {
    return { values: null, note: 'Tasks a month has to be a whole number. Showing the example instead.' }
  }
  if (num.sc > num.m) {
    return {
      values: null,
      note: 'Minutes saved a task, cautious cannot be more than the minutes a task takes now. Showing the example instead.',
    }
  }
  if (num.so < num.sc) {
    return {
      values: null,
      note: 'The optimistic saving cannot be lower than the cautious one. Showing the example instead.',
    }
  }
  if (num.so > num.m) {
    return {
      values: null,
      note: 'Minutes saved a task, optimistic cannot be more than the minutes a task takes now. Showing the example instead.',
    }
  }

  return { values: num as Values, note: null }
}

function run(v: Values) {
  const hoursC = (v.t * v.sc) / 60
  const hoursO = (v.t * v.so) / 60
  const valueC = hoursC * v.h
  const valueO = hoursO * v.h
  const netC = valueC - v.r
  const netO = valueO - v.r
  const yearC = netC * 12 - v.s
  const yearO = netO * 12 - v.s
  const monthsC = netC > 0 ? Math.ceil(v.s / netC) : null
  const monthsO = netO > 0 ? Math.ceil(v.s / netO) : null
  const needMin = v.h > 0 && v.t > 0 ? (v.s / 12 + v.r) / ((v.t * v.h) / 60) : null
  return { hoursC, hoursO, valueC, valueO, netC, netO, yearC, yearO, monthsC, monthsO, needMin }
}

function monthsLabel(from: number | null, to: number | null) {
  if (from === null || to === null) return null
  const low = Math.min(from, to)
  const high = Math.max(from, to)
  if (high === 0) return 'less than a month'
  if (low === high) return `${high} ${high === 1 ? 'month' : 'months'}`
  return `${low} to ${high} months`
}

const FIELD_DEFS = [
  { key: 't', label: 'Tasks a month', min: 1, max: 50000, step: 1, hint: '', prefix: '' },
  { key: 'm', label: 'Minutes each task takes now', min: 1, max: 1440, step: 1, hint: '', prefix: '' },
  { key: 'sc', label: 'Minutes you expect to save a task, cautious', min: 0, max: 1440, step: 1, hint: 'two', prefix: '' },
  { key: 'so', label: 'Minutes you expect to save a task, optimistic', min: 0, max: 1440, step: 1, hint: '', prefix: '' },
  { key: 'h', label: 'Your hourly cost', min: 0, max: 500, step: 0.01, hint: '', prefix: '$' },
  { key: 's', label: 'One-off setup cost', min: 0, max: 50000, step: 0.01, hint: 'Setup includes the hours you spend building it.', prefix: '$' },
  { key: 'r', label: 'Monthly running cost', min: 0, max: 5000, step: 0.01, hint: 'What you expect the platform to cost a month.', prefix: '$' },
] as const

export default function RoiCalculator({ search }: { search?: Search }) {
  const { values, note } = readValues(search ?? {})
  const isExample = values === null
  const v = values ?? EXAMPLE
  const r = run(v)

  const money0 = v.h === 0
  const paidBoth = r.netC > 0 && r.netO > 0 && r.yearC > 0
  const onlyOptimistic = r.netC <= 0 && r.netO > 0
  const monthlyNotYearOne = r.netC > 0 && r.yearC <= 0
  const noPayback = r.netO <= 0 && r.needMin !== null && r.needMin <= v.m
  const noPaybackCant = r.netO <= 0 && (r.needMin === null || r.needMin > v.m)

  const needMinLabel = r.needMin === null ? null : Math.round(r.needMin)

  const result = (() => {
    if (isExample) {
      return (
        <>
          <h3 className="text-base font-bold text-white">Example, using our numbers</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Four runs a month of an hour-long job, 30 to 45 minutes saved, $40 an hour, $400 to
            build, $20 a month to run.
          </p>
          <p className="mt-3 text-lg font-bold text-white">
            First year, after costs: {money(r.yearC)} to {money(r.yearO)}. Break-even:{' '}
            {monthsLabel(r.monthsC, r.monthsO)}.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            That is {hours(r.hoursC)} to {hours(r.hoursO)} hours a month back, worth{' '}
            {money(r.valueC)} to {money(r.valueO)} at $40 an hour. It needs{' '}
            {needMinLabel} minutes saved a task to pay back within a year, less than the 30 to 45
            we assumed. Arithmetic on numbers, not a measured result, not a promise.
          </p>
        </>
      )
    }

    const monthText = monthsLabel(r.monthsC, r.monthsO)

    return (
      <>
        <h3 className="text-base font-bold text-white">Your numbers</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          {v.t.toLocaleString('en-US')} tasks a month, {v.sc} to {v.so} minutes saved a task,{' '}
          {money(v.h)} an hour, {money(v.s)} to build, {money(v.r)} a month to run.
        </p>

        {paidBoth && (
          <>
            <p className="mt-3 text-lg font-bold text-white">
              First year, after costs: {money(r.yearC)} to {money(r.yearO)}. Break-even:{' '}
              {monthText}.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              That is {hours(r.hoursC)} to {hours(r.hoursO)} hours a month back, worth{' '}
              {money(r.valueC)} to {money(r.valueO)} at {money(v.h)} an hour.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              Arithmetic on what you typed, not a measured result, and not a promise. If the
              automation saves less than {v.sc} minutes a task, the cautious case is the one you
              get.
            </p>
          </>
        )}

        {onlyOptimistic && (
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            At your cautious estimate this does not cover its costs in the first year. At the
            optimistic one it breaks even in {r.monthsO} {r.monthsO === 1 ? 'month' : 'months'}.
            {needMinLabel !== null
              ? ` It needs ${needMinLabel} minutes saved a task to pay back within a year.`
              : ''}
          </p>
        )}

        {monthlyNotYearOne && (
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            It pays back {money(r.netC)} to {money(r.netO)} a month, but the {money(v.s)} setup
            takes {monthText} to clear, so year one is still down.
          </p>
        )}

        {noPayback && !noPaybackCant && (
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            At these numbers it does not pay back. The platform costs {money(v.r)} a month and the
            time you save is worth {money(r.valueO)} at best.
            {needMinLabel !== null
              ? ` It would need ${needMinLabel} minutes saved a task to break even in a year.`
              : ''}
          </p>
        )}

        {noPaybackCant && (
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            At these numbers it does not pay back, and it cannot: even saving all {v.m} minutes of
            a task would not cover {money(v.r)} a month.
          </p>
        )}

        {money0 && (
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            You left the hourly cost at zero, so this shows hours, not money.
          </p>
        )}
      </>
    )
  })()

  return (
    <section id="roi-calculator" className="my-12 scroll-mt-24">
      <h2 className="text-3xl font-bold text-white mb-4 leading-tight">
        Does it pay for itself? Put your numbers in
      </h2>
      <p className="text-lg leading-relaxed text-slate-300 mb-6">
        The rest of this page prices the tools. This works out whether the job is worth automating
        at all. Seven numbers, the arithmetic in full, no tool named at the end.
      </p>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 sm:p-6">
        {note && (
          <p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {note}
          </p>
        )}

        <div className="grid gap-8 md:grid-cols-2">
          <form
            method="get"
            action="/blog/best-ai-automation-tools-small-business#roi-calculator"
            className="space-y-4"
          >
            <fieldset>
              <legend className="text-sm font-black uppercase tracking-widest text-slate-400 mb-4">
                Your numbers
              </legend>
              <div className="space-y-4">
                {FIELD_DEFS.map((field) => (
                  <div key={field.key}>
                    <label
                      htmlFor={`roi-${field.key}`}
                      className="block text-sm font-medium text-slate-200 mb-1"
                    >
                      {field.label}
                      {field.prefix ? ' ($)' : ''}
                    </label>
                    <input
                      id={`roi-${field.key}`}
                      name={field.key}
                      type="number"
                      inputMode="decimal"
                      step={field.step}
                      min={field.min}
                      max={field.max}
                      defaultValue={isExample ? undefined : String(v[field.key as keyof Values])}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
                    />
                    {field.hint === 'two' && (
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        Two estimates, because nobody knows the minutes saved in advance. Both are
                        yours: we supply no default.
                      </p>
                    )}
                    {field.hint && field.hint !== 'two' && (
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">{field.hint}</p>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="submit"
                className="mt-5 w-full rounded-lg bg-cyan-500 px-4 py-2.5 font-bold text-slate-950 transition-colors hover:bg-cyan-400"
              >
                Work it out
              </button>
            </fieldset>
          </form>

          <div>
            <section aria-live="polite" className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              {result}
            </section>

            <div className="mt-5">
              <h3 className="text-sm font-black uppercase tracking-widest text-slate-400 mb-2">
                The arithmetic, in full
              </h3>
              <dl className="space-y-1.5 text-sm leading-relaxed text-slate-300">
                <div>
                  <dt className="inline text-slate-400">Hours saved a month</dt>{' '}
                  <dd className="inline">= tasks × minutes saved a task ÷ 60.</dd>
                </div>
                <div>
                  <dt className="inline text-slate-400">What that time is worth</dt>{' '}
                  <dd className="inline">= hours saved × your hourly cost.</dd>
                </div>
                <div>
                  <dt className="inline text-slate-400">Monthly net</dt>{' '}
                  <dd className="inline">= that value minus the monthly running cost.</dd>
                </div>
                <div>
                  <dt className="inline text-slate-400">First year</dt>{' '}
                  <dd className="inline">= monthly net × 12, minus the setup cost.</dd>
                </div>
                <div>
                  <dt className="inline text-slate-400">Break-even</dt>{' '}
                  <dd className="inline">
                    = setup cost ÷ monthly net, rounded up. At zero or less it never breaks even.
                  </dd>
                </div>
              </dl>
              <p className="mt-2 text-sm text-slate-400">
                Run it twice, once with each of your two estimates.
              </p>
            </div>
          </div>
        </div>
      </div>

      <p className="mt-6 text-lg leading-relaxed text-slate-300">
        That verdict names no tool. Saved time is money only if you bill it or avoid a hire;
        otherwise it is hours back, worth having but not visible in your bank account. Somebody has
        to fix the thing when it breaks: if that person does not exist in six months, do not
        automate it yet. If it does pay back, the platform is the next question.
      </p>
    </section>
  )
}

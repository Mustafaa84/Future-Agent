'use client'

import { useState, type FormEvent } from 'react'

type State = 'idle' | 'sending' | 'done' | 'rate' | 'error'

const FILES = [
  { href: '/sample/watch-history.json', label: 'watch-history.json', note: 'the workflow, exactly as it ran' },
  { href: '/sample/silent-failures.pdf', label: 'silent-failures.pdf', note: 'the one-page note on the four failures' },
]

export default function SampleGate() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<State>('idle')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state === 'sending') return
    if (!email.includes('@')) return
    setState('sending')
    try {
      const response = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: 'sample-watch-history' }),
      })
      if (response.status === 429) {
        setState('rate')
        return
      }
      // The route answers 200 even when nothing was written, so the body decides, not the status.
      const body = await response.json().catch(() => null)
      const recorded = Boolean(body && (body.success === true || body.recorded === true))
      setState(recorded ? 'done' : 'error')
    } catch {
      setState('error')
    }
  }

  if (state === 'done') {
    return (
      <div className="rounded-2xl border border-emerald-600/60 bg-slate-900/80 p-6">
        <h2 className="text-lg font-semibold text-white">Here are your two files</h2>
        <ul className="mt-4 space-y-3">
          {FILES.map((file) => (
            <li key={file.href}>
              <a
                className="font-semibold text-cyan-400 underline decoration-cyan-700 hover:text-cyan-300"
                href={file.href}
                download
              >
                {file.label}
              </a>
              <span className="text-sm text-slate-400"> — {file.note}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-slate-400">
          Both files stay at those addresses. Keep the note next to the workflow; the failures it lists are the ones that
          cost an afternoon rather than an error message.
        </p>
        <p className="mt-4 text-sm text-slate-300">
          The file you just got is the run history from the free workflows. The paid pack has the four workflows with their
          run logs, the ten traps and the cost decision sheet - it is a paid pack, $29 during launch against $39 regular,
          at{' '}
          <a
            className="font-semibold text-cyan-400 underline decoration-cyan-700 hover:text-cyan-300"
            href="https://payhip.com/b/6i4Sl"
            target="_blank"
            rel="noopener noreferrer"
          >
            payhip.com/b/6i4Sl
          </a>{' '}
          (price read 1 January 2027).
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
      <h2 className="text-lg font-semibold text-white">Get the workflow file</h2>
      <p className="mt-2 text-sm text-slate-300">
        One address gets you two things: watch-history.json, the workflow above exactly as it ran, and the one-page note on
        the four ways a workflow like it fails.
      </p>
      <p className="mt-2 text-sm text-slate-400">
        That address joins the Future Agent list, which is a newsletter: one email a week at most, usually less, and only
        when there is a new workflow or a price change worth knowing. If a paid build kit ever exists you will hear about it
        once; the workflow above is yours either way and does not depend on it. Reply &quot;stop&quot; to any email and you are
        off the list that day, no link to hunt for.
      </p>
      <form className="mt-4 space-y-3" onSubmit={submit}>
        <input
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={state === 'sending'}
          className="w-full rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/40 transition hover:bg-cyan-400 disabled:opacity-60"
        >
          {state === 'sending' ? 'Sending…' : 'Send me the workflow'}
        </button>
      </form>
      <p className="mt-3 text-[11px] text-slate-500">We store the address, the date, and the page it came from. Nothing else.</p>
      {state === 'rate' ? (
        <p className="mt-3 text-sm text-amber-400">
          Too many tries from this connection. Wait an hour and try again, or reply to any Future Agent email and I will
          send the files by hand.
        </p>
      ) : null}
      {state === 'error' ? (
        <p className="mt-3 text-sm text-amber-400">That did not save. Try once more, or reply to any Future Agent email.</p>
      ) : null}
    </div>
  )
}

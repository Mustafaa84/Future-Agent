import type { Metadata } from 'next'
import Link from 'next/link'
import { socialMetadata } from '@/lib/seo/social'
import SampleGate from './SampleGate'

const TITLE = 'n8n: a daily watch that keeps a readable history (2026)'
const DESCRIPTION =
  'One n8n workflow that checks a number every morning, writes a line to a file and tells you when it moves, with the fix that keeps the file parseable.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  ...socialMetadata({ title: TITLE, description: DESCRIPTION, path: '/free/n8n-daily-watch' }),
}

const BREADCRUMB = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://futureagent.net' },
    { '@type': 'ListItem', position: 2, name: 'Free workflow', item: 'https://futureagent.net/free/n8n-daily-watch' },
  ],
}

const RUNS = [
  { run: '1', previous: 'none stored yet', value: '216,177', changed: 'no', time: '502 ms' },
  { run: '2', previous: '216,177', value: '216,177', changed: 'no', time: '121 ms' },
  { run: '3', previous: '216,177', value: '216,177', changed: 'no', time: '195 ms' },
  { run: '4, stored value set to 1', previous: '1', value: '216,177', changed: 'yes', time: '459 ms' },
]

export default function Page() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(BREADCRUMB) }} />
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-xs font-black uppercase tracking-widest text-cyan-400/80 italic">Free workflow</p>
        <h1 className="mt-2 text-3xl font-black text-white sm:text-4xl">
          The n8n workflow that watches something for you, and keeps a history of what it saw
        </h1>
        <p className="mt-4 text-lg text-slate-300">
          One workflow, built and run on 1 January 2027. It checks a number every morning, writes one line to a file, and
          tells you when it moves. The file stays readable because of a fix most tutorials leave out.
        </p>

        <h2 className="mt-10 text-2xl font-bold text-white">What it does</h2>
        <p className="mt-3 text-slate-300">
          Six nodes, counting the trigger the command line needs. A schedule fires at 08:00, an HTTP request reads a public
          API, and one Code node compares today&apos;s number with the last one it stored, then builds a single line of JSON
          that ends in a newline. Convert to File turns that line into text, and the file node appends it. Nothing else: no
          database, no second service, no Google account.
        </p>
        <p className="mt-3 text-slate-300">
          What the runs recorded on n8n 1.123.113, on a local install:
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-left text-slate-400">
                <th className="border-b border-slate-800 py-2 pr-3 font-semibold">Run</th>
                <th className="border-b border-slate-800 py-2 pr-3 font-semibold">Previous</th>
                <th className="border-b border-slate-800 py-2 pr-3 font-semibold">Value read</th>
                <th className="border-b border-slate-800 py-2 pr-3 font-semibold">Reported a change</th>
                <th className="border-b border-slate-800 py-2 font-semibold">Execution</th>
              </tr>
            </thead>
            <tbody>
              {RUNS.map((row) => (
                <tr key={row.run}>
                  <td className="border-b border-slate-800/60 py-2 pr-3">{row.run}</td>
                  <td className="border-b border-slate-800/60 py-2 pr-3">{row.previous}</td>
                  <td className="border-b border-slate-800/60 py-2 pr-3">{row.value}</td>
                  <td className="border-b border-slate-800/60 py-2 pr-3">{row.changed}</td>
                  <td className="border-b border-slate-800/60 py-2">{row.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-slate-400">
          The first run is slower because the HTTP connection is cold. After that the request dominates every execution; the
          comparison is microseconds.
        </p>

        <h2 className="mt-10 text-2xl font-bold text-white">The trap the file already solves</h2>
        <p className="mt-3 text-slate-300">
          Append mode adds nothing between one run&apos;s output and the next. Three successful runs write three JSON objects
          onto one line, every run reports success, and the file stops parsing. The first error anyone sees is{' '}
          <code className="rounded bg-slate-800 px-1 text-slate-200">Extra data: line 1 column 49</code>, weeks later, when
          they try to read the history they were keeping.
        </p>
        <p className="mt-3 text-slate-300">
          The fix is one newline and one node setting: the Code node ends every record with a newline, and Convert to File
          writes text rather than JSON. Both are in the file you get.
        </p>

        <h2 className="mt-10 text-2xl font-bold text-white">What it is not</h2>
        <p className="mt-3 text-slate-300">
          Not a template pack and not the paid build kit. The two workflows from the beginner article stay free, with their
          files, whether or not anyone gives an address:{' '}
          <Link
            className="underline decoration-slate-600 hover:text-slate-300"
            href="/blog/how-to-use-n8n-to-automate-basic-daily-tasks"
          >
            how to use n8n to automate basic daily tasks
          </Link>
          .
        </p>

        <div className="mt-10">
          <SampleGate />
        </div>
      </div>
    </div>
  )
}

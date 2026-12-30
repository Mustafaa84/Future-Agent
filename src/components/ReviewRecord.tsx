import Link from 'next/link'
import { articleLines, toolLines } from '@/lib/review-record.mjs'
import type { ArticleRecord, ToolRecord } from '@/lib/review-record'

// The record of what was checked for this page, as counts over the files that
// hold it (data/article-facts.json, data/source-ledger.json). Every line comes
// from review-record.mjs; this file decides layout and nothing else, so a number
// here cannot be typed by hand.
//
// The tone is a lab notebook. It states what was done and what was not done,
// without apology: "none recorded" is a fact about the method, and softening it
// would read as hiding something.

function Lines({ lines }: { lines: string[] }) {
  return (
    <ul className="mt-3 space-y-1.5">
      {lines.map((line) => (
        <li key={line} className="break-words">
          {line}
        </li>
      ))}
    </ul>
  )
}

export default function ReviewRecord({
  record,
  className = '',
}: {
  record: ArticleRecord | ToolRecord | null
  className?: string
}) {
  if (!record) return null
  const lines = record.kind === 'article' ? articleLines(record) : toolLines(record)
  if (!lines.length) return null

  return (
    <section
      id="how-this-page-was-checked"
      aria-labelledby="how-this-page-was-checked-title"
      className={`rounded-xl border border-slate-800 bg-slate-900/40 p-5 text-sm leading-relaxed text-slate-400 ${className}`}
    >
      <h2
        id="how-this-page-was-checked-title"
        className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500"
      >
        How this page was checked
      </h2>
      <Lines lines={lines} />
      <p className="mt-3 text-xs text-slate-500">
        <Link href="/how-we-check" className="underline decoration-slate-600 underline-offset-2 hover:text-slate-300">
          What a claim is, and how each one is checked
        </Link>
      </p>
    </section>
  )
}

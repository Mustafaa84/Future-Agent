import Link from 'next/link'
import type { ReactNode } from 'react'
import { KNOWN_SOURCE_HOSTS } from './known-sources'

// Review text is stored as plain text and rendered as plain text: no HTML is
// interpreted, which is why a section can never break the page's markup. What
// plain text loses is the link. Two kinds are turned back into anchors here, and
// only these two:
//
//   /tools/elevenlabs        an internal path, always safe, because it is a route
//                            on this site and nothing else can be meant by it
//   https://muse.ai/...      an absolute URL, but only when its host is one our
//                            source ledger already cites. A link a reader can
//                            click is an endorsement of where it goes, so a URL
//                            from a domain we have not vetted stays as text.
//
// Everything else is returned untouched, and the output is React elements, never
// dangerouslySetInnerHTML, so a stray "<script>" in a review renders as the
// characters it is.
const TOKEN = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])|(^|[\s(])(\/(?!\/)[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)*)/gi

export function linkify(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let last = 0
  let key = 0
  for (const match of text.matchAll(TOKEN)) {
    const [whole, url, lead, path] = match
    const start = match.index ?? 0
    const before = lead ? start + lead.length : start
    if (before > last) nodes.push(text.slice(last, before))
    if (url) {
      let host = ''
      try {
        host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
      } catch {
        host = ''
      }
      if (host && KNOWN_SOURCE_HOSTS.has(host)) {
        nodes.push(
          <a key={key++} href={url} target="_blank" rel="noopener noreferrer nofollow" className="text-blue-300 underline hover:text-blue-200">
            {url}
          </a>
        )
      } else {
        nodes.push(url)
      }
    } else if (path) {
      nodes.push(
        <Link key={key++} href={path} className="text-blue-300 underline hover:text-blue-200">
          {path}
        </Link>
      )
    }
    last = start + whole.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

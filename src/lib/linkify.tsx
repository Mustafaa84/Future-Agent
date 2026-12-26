import Link from 'next/link'
import type { ReactNode } from 'react'
import { KNOWN_SOURCE_HOSTS } from './known-sources'
import { tokenize } from './linkify-tokens'

// Review text is stored and rendered as plain text, so no HTML is interpreted and
// a section can never break the page's markup. What plain text loses is the link;
// tokenize() decides which spans are links (see linkify-tokens.ts), and this file
// only turns them into elements. Never dangerouslySetInnerHTML: a stray
// "<script>" in a review renders as the characters it is.
export function linkify(text: string): ReactNode[] {
  return tokenize(text, (host) => KNOWN_SOURCE_HOSTS.has(host)).map((token, i) => {
    if (token.type === 'internal') {
      return (
        <Link key={i} href={token.value} className="text-blue-300 underline hover:text-blue-200">
          {token.label ?? token.value}
        </Link>
      )
    }
    if (token.type === 'external') {
      return (
        <a key={i} href={token.value} target="_blank" rel="noopener noreferrer nofollow" className="text-blue-300 underline hover:text-blue-200">
          {token.label ?? token.value}
        </a>
      )
    }
    return token.value
  })
}

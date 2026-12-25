#!/usr/bin/env node
// Fixtures for the review-text linker: the external branch has no live instance
// yet, so it is proven here rather than by pasting a URL into a published review.
//
// The allowlist these tests rely on is GENERATED. src/lib/known-sources.ts is
// written by scripts/sync-known-sources.mjs from data/source-ledger.json, because
// a link a reader can click is an endorsement of where it goes: the only domains
// we may link are the pages our ledger already cites. Do not hand-edit that file,
// and do not add a host to a test that the ledger does not carry - the test would
// pass while the site refused to link it.
import { tokenize } from '../src/lib/linkify-tokens.ts'
import { KNOWN_SOURCE_HOSTS } from '../src/lib/known-sources.ts'

let failures = 0
const check = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log(`${ok ? 'ok  ' : 'BAD '} ${name}`)
  if (!ok) console.log(`      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(actual)}`)
}

const known = (host) => KNOWN_SOURCE_HOSTS.has(host)

check(
  'a vetted host becomes an external link',
  tokenize('Plans are on https://elevenlabs.io/pricing today.', known),
  [
    { type: 'text', value: 'Plans are on ' },
    { type: 'external', value: 'https://elevenlabs.io/pricing', host: 'elevenlabs.io' },
    { type: 'text', value: ' today.' },
  ]
)

check(
  'an unvetted host stays text',
  tokenize('See https://not-in-our-ledger.example/x for more.', known),
  [
    { type: 'text', value: 'See ' },
    { type: 'blocked', value: 'https://not-in-our-ledger.example/x' },
    { type: 'text', value: ' for more.' },
  ]
)

check(
  'script tags stay characters',
  tokenize('<script>alert(1)</script>', known),
  [{ type: 'text', value: '<script>alert(1)</script>' }]
)

check(
  'a path with a query string keeps it',
  tokenize('Read /blog/muse-by-meta-review?utm_source=review now.', known),
  [
    { type: 'text', value: 'Read ' },
    { type: 'internal', value: '/blog/muse-by-meta-review?utm_source=review' },
    { type: 'text', value: ' now.' },
  ]
)
check(
  'a path with a trailing slash keeps it',
  tokenize('See (/tools/elevenlabs/) for the tool.', known),
  [
    { type: 'text', value: 'See (' },
    { type: 'internal', value: '/tools/elevenlabs/' },
    { type: 'text', value: ') for the tool.' },
  ]
)

check('the allowlist carries a host the site cites', KNOWN_SOURCE_HOSTS.has('elevenlabs.io'), true)
check('the allowlist is not empty', KNOWN_SOURCE_HOSTS.size > 20, true)

console.log(failures === 0 ? '\nlinkify: PASS - every fixture behaved' : `\nlinkify: FAIL - ${failures} fixture(s) wrong`)
process.exit(failures === 0 ? 0 : 1)

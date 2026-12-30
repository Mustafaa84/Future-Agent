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

// Markdown-style anchor text: [what the reader sees](where it goes). The gates are
// the same as for a bare URL - an internal path, or a host the ledger cites - and
// anything that does not match those stays the characters the writer typed.
check(
  'link text on a vetted host renders the text and keeps the href',
  tokenize('reported by [TechCrunch](https://techcrunch.com/2026/09/08/x/) that day', known),
  [
    { type: 'text', value: 'reported by ' },
    { type: 'external', value: 'https://techcrunch.com/2026/09/08/x/', host: 'techcrunch.com', label: 'TechCrunch' },
    { type: 'text', value: ' that day' },
  ]
)
check(
  'link text on an unvetted host stays literal',
  tokenize('see [this](https://not-in-our-ledger.example/x) please', known),
  [
    { type: 'text', value: 'see ' },
    { type: 'blocked', value: '[this](https://not-in-our-ledger.example/x)' },
    { type: 'text', value: ' please' },
  ]
)
// A malformed sequence must not become an anchor with link text. The brackets
// stay characters; a bare URL inside them is still a bare URL, which is what it
// was before this feature existed, so the invariant is "no label was formed".
check(
  'a nested or unclosed bracket never becomes an anchor with link text',
  tokenize('[[nested]](https://techcrunch.com/a) and [open(https://techcrunch.com/b)', known).some((t) => t.label),
  false
)
check(
  'the brackets in a malformed sequence stay as characters',
  tokenize('[[nested]](https://techcrunch.com/a)', known).filter((t) => t.type === 'text').map((t) => t.value).join(''),
  '[[nested]]()'
)
check(
  'link text with angle brackets is text inside the anchor, not markup',
  tokenize('[<script>alert(1)</script>](https://techcrunch.com/c)', known),
  [{ type: 'external', value: 'https://techcrunch.com/c', host: 'techcrunch.com', label: '<script>alert(1)</script>' }]
)
check(
  'link text on an internal path renders the text',
  tokenize('read [the Muse review](/tools/muse-ai) next', known),
  [
    { type: 'text', value: 'read ' },
    { type: 'internal', value: '/tools/muse-ai', label: 'the Muse review' },
    { type: 'text', value: ' next' },
  ]
)

// The escaping is the thing that protects the component, so the regression that
// would undo it silently is a raw anchor in a body turning into an element. The
// tag characters must stay characters; the URL inside them is a bare URL, which
// this renderer has always linked, and that is the only part that becomes clickable.
check(
  'a raw anchor tag in a body stays characters, never an element',
  tokenize('<a href="https://elevenlabs.io/pricing">plans</a>', known),
  [
    { type: 'text', value: '<a href="' },
    { type: 'external', value: 'https://elevenlabs.io/pricing', host: 'elevenlabs.io' },
    { type: 'text', value: '">plans</a>' },
  ]
)
check(
  'a raw anchor to a host we have not vetted keeps its tag as characters',
  tokenize('<a href="https://not-in-our-ledger.example/x">plans</a>', known),
  [
    { type: 'text', value: '<a href="' },
    { type: 'blocked', value: 'https://not-in-our-ledger.example/x' },
    { type: 'text', value: '">plans</a>' },
  ]
)
// The markdown form takes an http(s) URL or a path on this site and nothing else,
// so a scheme that would execute stays the characters the writer typed.
check(
  'a javascript: target in link text is text, not an anchor',
  tokenize('[click](javascript:alert(1))', known),
  [{ type: 'text', value: '[click](javascript:alert(1))' }]
)
check(
  'a data: target in link text is text, not an anchor',
  tokenize('[click](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)', known),
  [{ type: 'text', value: '[click](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)' }]
)
check(
  'a protocol-relative target in link text is text, not an anchor',
  tokenize('[click](//not-in-our-ledger.example/x)', known),
  [{ type: 'text', value: '[click](//not-in-our-ledger.example/x)' }]
)

check('the allowlist carries a host the site cites', KNOWN_SOURCE_HOSTS.has('elevenlabs.io'), true)
check('the allowlist is not empty', KNOWN_SOURCE_HOSTS.size > 20, true)

console.log(failures === 0 ? '\nlinkify: PASS - every fixture behaved' : `\nlinkify: FAIL - ${failures} fixture(s) wrong`)
process.exit(failures === 0 ? 0 : 1)

#!/usr/bin/env node
/**
 * Cases for src/lib/review-markup.mjs, the save-path refusal for a raw HTML tag
 * in review text.
 *
 * Two halves, and the second one is the half that keeps the guard alive:
 *
 *   refuses   a tag pasted from a draft, in any of the shapes a writer would
 *             paste, whether the save passes a string or a whole section object
 *   passes    the prose our reviews actually contain, including comparison
 *             signs. A guard that refuses "under <5 minutes" or "cost < $20"
 *             gets switched off, and then it misses the anchor that shipped.
 *
 * The refusal exists because the page escapes review text: a pasted anchor
 * never becomes a link, it becomes the characters of the tag with its URL
 * linked in the middle, on a live page. That is a thing to catch at the save,
 * not to discover in a screenshot.
 *
 * Usage: node scripts/test-content-guard.mjs
 */
import { findMarkupTag, markupMessage } from '../src/lib/review-markup.mjs'

let failures = 0
const check = (name, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log(`${ok ? 'ok  ' : 'BAD '} ${name}`)
  if (!ok) console.log(`      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(actual)}`)
}

// ── refuses ────────────────────────────────────────────────────────────────
const refused = [
  ['an anchor pasted from a draft', '<a href="https://example.com/pricing">the pricing page</a>'],
  ['an anchor with no attributes', 'read <a>this</a> next'],
  ['a closing tag on its own', 'the table ends here </div> and the prose continues'],
  ['a script tag', 'before <script>alert(1)</script> after'],
  ['a self-closing tag', 'see <img src="x.png" /> here'],
  ['a tag in upper case', 'SEE <A HREF="https://example.com">THIS</A>'],
  ['a line break tag', 'one line<br>two line'],
]
for (const [name, text] of refused) {
  check(`refuses ${name}`, markupMessage(text, 'this review section') === null, false)
}

check(
  'the message names the tag that was found',
  markupMessage('<a href="https://example.com">x</a>', 'this review section').includes('<a href="https://example.com">'),
  true
)
check(
  'the message says what to write instead',
  ['[anchor text](/path)', '[anchor text](https://host/page)'].every((s) =>
    markupMessage('<a href="https://example.com">x</a>', 'this review section').includes(s)
  ),
  true
)
check(
  'a section object is refused on its content, and the field is named',
  markupMessage({ title: 'What it costs', content: '<div>plans</div>' }, 'this review section').includes('in content'),
  true
)
check(
  'an array of sections is walked',
  markupMessage([{ title: 'ok', content: 'plain' }, { title: 'ok', content: '<p>tagged</p>' }], 'this review') !== null,
  true
)
check(
  'the review intro is refused the same way',
  markupMessage({ intro: 'Try <b>this</b> tool' }, 'this tool review').includes('in intro'),
  true
)

// ── passes ─────────────────────────────────────────────────────────────────
const passed = [
  ['a markdown link with anchor text', 'the [personal AI agents comparison](/blog/personal-ai-agents-what-each-one-will-do) puts it next to six others'],
  ['a bare path', 'The AI tools directory (/tools) lists what we track.'],
  ['a markdown link to an outside page', 'reported by [TechCrunch](https://techcrunch.com/2026/09/08/x/) that day'],
  ['a comparison sign with a number', 'Setup takes under <5 minutes on the free plan.'],
  ['a price comparison', 'Cheaper than the others: cost < $20 per month, and 10 < 20.'],
  ['two names and a comparison sign', 'n8n < Zapier on price, but Zapier > n8n on integrations'],
  ['an arrow written in characters', 'Free plan -> paid plan -> team plan'],
  ['an already-escaped entity', 'The page shows &lt;a href&gt; as characters, which is the point.'],
  ['prose with quotes and apostrophes', `Meta's own words: "AI that gets it done for you".`],
  ['an empty string', ''],
]
for (const [name, text] of passed) {
  check(`passes ${name}`, markupMessage(text, 'this review section'), null)
}
check('passes a missing value', markupMessage(null, 'this review section'), null)
check('passes an undefined value', markupMessage(undefined, 'this review section'), null)
check(
  'passes a section object with no tags in it',
  markupMessage({ title: 'What it costs', content: 'Plans start at $20. See [the index](/ai-tool-pricing-index).' }, 'this review section'),
  null
)

// The detector on its own, since a caller may want just the tag.
check('findMarkupTag returns the tag', findMarkupTag('x <a href="/y">z</a>'), '<a href="/y">')
check('findMarkupTag returns null for prose', findMarkupTag('under <5 minutes'), null)

console.log(failures === 0 ? '\nreview-markup: PASS - every case behaved' : `\nreview-markup: FAIL - ${failures} case(s) wrong`)
process.exit(failures === 0 ? 0 : 1)

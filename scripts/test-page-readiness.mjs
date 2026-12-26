#!/usr/bin/env node
// Fixtures for the "is this page still painting" predicate that decides whether
// check-source-ledger buys a slow second and third read. The retry itself is two
// more reads of the same page; what can be wrong is the decision, so the decision
// is what is tested here.
import { looksUnfinished, SHORT_BODY } from './lib/page-readiness.mjs'

let failures = 0
const check = (name, actual, expected) => {
  const ok = actual === expected
  if (!ok) failures += 1
  console.log(`${ok ? 'ok  ' : 'BAD '} ${name}`)
  if (!ok) console.log(`      expected ${expected}, got ${actual}`)
}

// A capture we hold for the entry: the yardstick.
const lastCapture = 'Manus Pricing Plans ' + 'Free $0 a month 300 credits a day '.repeat(40)

check(
  'a body at 40% of the last capture looks unfinished',
  looksUnfinished(lastCapture.slice(0, Math.floor(lastCapture.length * 0.4)), lastCapture),
  true
)
check(
  'a body the same size as the last capture looks finished',
  looksUnfinished(lastCapture, lastCapture),
  false
)
check(
  'a short body that says it is loading looks unfinished',
  looksUnfinished('Loading your plans, please wait a moment.', ''),
  true
)
check(
  'a short but complete page does not trigger a re-read',
  looksUnfinished(
    'ElevenLabs Pricing. Starter is $5 a month and Creator is $22 a month, billed monthly. Both include commercial use.',
    ''
  ),
  false
)
check('a page with no prior capture and real text is read as finished', looksUnfinished('x'.repeat(SHORT_BODY + 50), ''), false)
check('an empty body looks unfinished', looksUnfinished('', ''), true)
check(
  'a short body with no loading words and no capture is finished',
  looksUnfinished('Contact sales for pricing.', ''),
  false
)

console.log(failures === 0 ? '\nreadiness: PASS - the predicate decides every fixture correctly' : `\nreadiness: FAIL - ${failures} fixture(s) wrong`)
process.exit(failures === 0 ? 0 : 1)

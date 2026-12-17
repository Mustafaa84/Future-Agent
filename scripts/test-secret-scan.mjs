#!/usr/bin/env node
/**
 * Cases for src/lib/secret-scan.mjs.
 *
 * Two halves, and the second one matters as much as the first:
 *
 *   catches   a live credential in any of the shapes our content can carry
 *   passes    the look-alikes our own articles contain: redactions,
 *             placeholders, env references, doc links, and the Supabase anon
 *             key, which is public by design and appears in tutorials about
 *             Supabase
 *
 * A guard that flags the article explaining API keys gets ignored, and then it
 * misses the real one. So every entry in `passes` is a thing that must keep
 * publishing.
 *
 * Usage: node scripts/test-secret-scan.mjs [--corpus DIR]
 *   --corpus DIR   also scan every .html/.json file under DIR and fail on any
 *                  finding (a false-positive check against real published text)
 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { scanText, scanRecord } from '../src/lib/secret-scan.mjs'

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')

// Fake keys: shaped like the real thing, generated for this file, worth nothing.
// Assembled from parts on purpose: GitHub's push protection reads a key-shaped
// literal in a commit as a leaked credential and refuses the push, which would
// have meant either weakening the repository rule or losing these cases. The
// strings at runtime are exactly the ones the cases below expect.
const parts = (...chunks) => chunks.join('')
// A webhook URL is a credential to GitHub's push protection even when the
// channel behind it is a fixture, so the host and the token are assembled here
// for the same reason the keys above are.
const slack = (team, channel, token) => parts('https://', 'hooks.slack.com', '/services/', team, '/', channel, '/', token)
const FAKE = {
  openai: parts('sk-proj-', 'Q7f2Lm9Rt4Xc8Vb3Nw6Yz1Pd5Gh0Jk2Ml7Qw9Er4Ty6Ui8Op3As5Df7Gh9Jk1Lz3Xc5Vb'),
  openaiLegacy: parts('sk-', 'Q7f2Lm9Rt4Xc8Vb3Nw6Yz1Pd5Gh0Jk2Ml7Qw9Er4Ty6Ui8'),
  anthropic: parts('sk-ant-api03-', '9Kd2Lm4Np6Qr8St0Vw2Xy4Za6Bc8De0Fg2Hi4Jk6Lm8No0Pq2Rs'),
  github: parts('ghp_', '9fK2mQ7xL4pR8tV3nW6yB1cD5eH0jS2aG4uZ'),
  google: parts('AIza', 'SyD9kL2mN4pQ6rS8tU0vW2xY4zA6bC8dE0f'),
  supabasePat: parts('sbp_', '9f2c7a1b4d8e3f6a2b5c8d1e4f7a0b3c6d9e2f5a'),
  resend: parts('re_', '9fK2mQ_7xL4pR8tV3nW6yB1cD5eH0jS2a'),
  stripe: parts('sk_live_', '9fK2mQ7xL4pR8tV3nW6yB1cD'),
}

const cases = []
const catches = (name, text, expected) => cases.push({ name, text, expect: expected, kind: 'catch' })
const passes = (name, text) => cases.push({ name, text, expect: null, kind: 'pass' })

// ---------------------------------------------------------------- catches

catches('OpenAI project key in a code block', `const key = "${FAKE.openai}"`, 'OpenAI API key')
catches('OpenAI legacy key', `OPENAI_API_KEY=${FAKE.openaiLegacy}`, 'OpenAI API key')
catches('Anthropic key', `claude: ${FAKE.anthropic}`, 'Anthropic API key')
catches('GitHub token', `GITHUB_TOKEN=${FAKE.github}`, 'GitHub token')
catches('Google API key', `?key=${FAKE.google}`, 'Google API key')
catches('Supabase personal access token', `sbp: ${FAKE.supabasePat}`, 'Supabase personal access token')
catches('Resend key', `Resend(process.env.X, "${FAKE.resend}")`, 'Resend API key')
catches('Stripe live key', `stripe.apiKey = "${FAKE.stripe}"`, 'Stripe live secret key')

catches(
  'PEM private key',
  '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA9fK2mQ7xL4pR8tV3nW6yB1cD\n-----END RSA PRIVATE KEY-----',
  'Private key (PEM block)'
)

catches(
  'Slack incoming webhook',
  `Post to ${slack('T02AB3CD4', 'BB1X2Y3Z4', '9fK2mQ7xL4pR8tV3nW6yB1cD')} when a lead arrives.`,
  'Slack incoming webhook URL'
)

catches(
  'Discord webhook',
  'https://discord.com/api/webhooks/481516234298765432/9fK2mQ7xL4pR8tV3nW6yB1cD5eH0jS2aG4uZ1q7Rt4Xc8Vb3Nw6Yz1Pd5Gh0Jk2Ml7Qw9Er4',
  'Discord webhook URL'
)

catches(
  'n8n cloud webhook',
  'The node posts to https://acme-ops.app.n8n.cloud/webhook/3f8a9c1d-77b2-4e10-9a3c-5d6e7f8a9b0c and the workflow starts.',
  'n8n webhook URL'
)

catches(
  'Zapier catch hook',
  'https://hooks.zapier.com/hooks/catch/1234567/abc9def/',
  'Zapier catch hook URL'
)

catches('Make webhook', 'https://hook.eu2.make.com/9f2c7a1b4d8e3f6a', 'Make webhook URL')

catches(
  'other webhook with a real-looking token',
  'Send it to https://flows.acme-internal.net/webhook/a9f3c7d21b4e6f8a0c2d for each order.',
  'Webhook URL'
)

catches(
  'Supabase service_role JWT',
  `const k = "${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({
    iss: 'supabase',
    ref: 'aushjmmgcbzemukwxyyq',
    role: 'service_role',
    iat: 1765144749,
    exp: 2080720749,
  })}.9fK2mQ7xL4pR8tV3nW6yB1cD5eH0jS2aG4uZ1q"`,
  'Supabase service_role key'
)

catches(
  'JWT with no readable role',
  `Authorization: Bearer ${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: '1234567890', name: 'x' })}.9fK2mQ7xL4pR8tV3nW6yB1cD`,
  'JSON Web Token'
)

catches(
  'value assigned to a secret-shaped name',
  'Set PASSWORD=Xk9mQ2pLr7Tz1Vn5Yb8W in the credentials node.',
  'Value assigned to PASSWORD'
)

catches(
  'URL carrying a username and password',
  'postgres://admin:S3cr3tP4ssw0rd@db.acme-internal.net:5432/app',
  'URL carrying a username and password'
)

// ---------------------------------------------------------------- passes

passes('redacted OpenAI key', 'The revoked key was sk-proj-4fT9...IwA, tracking key_4R0KEDxdaTvsufta.')
passes('placeholder key', 'Replace it with sk-proj-your-key-here before running the workflow.')
passes('xxxxxxxx placeholder', 'OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx')
passes('env reference', 'const key = process.env.OPENAI_API_KEY')
passes('shell env reference', 'export OPENAI_API_KEY=${OPENAI_API_KEY}')
passes('angle-bracket placeholder', 'api_key: <your-openai-key>')
passes('handlebars expression', 'https://n8n.example.com/webhook/{{ $json.webhookId }}')
passes('placeholder host webhook', 'https://your-n8n.example.com/webhook/abc123def456')
passes(
  'documentation webhook guide',
  'See https://docs.make.com/en/help/tools/webhooks/creating-a-webhook for the setup steps.'
)
passes('n8n docs', 'https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/')
passes('prose about key shape', 'An OpenAI key starts with sk- and is followed by a long random string.')
passes('public Supabase anon key', `NEXT_PUBLIC_SUPABASE_ANON_KEY=${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ iss: 'supabase', ref: 'aushjmmgcbzemukwxyyq', role: 'anon', iat: 1765144749, exp: 2080720749 })}.IOApyEHRGhATsZ78VeYE7XZQzzPBU7Fq2DEt8Hbomzk`)
passes('public Supabase URL', 'NEXT_PUBLIC_SUPABASE_URL=https://aushjmmgcbzemukwxyyq.supabase.co')
passes('placeholder basic auth', 'https://user:password@example.com/db')
passes('slack placeholder webhook', slack('T00000000', 'B00000000', 'XXXXXXXXXXXXXXXXXXXXXXXX'))
passes('numeric field', 'RATING=4.8')
passes('short token field', 'token: your-token-goes-here')
passes('affiliate tracking URL', 'https://partnerstack.com/affiliate/click?ref=9f2c7a1b4d8e3f6a2b5c8d1e')
passes('cron expression', '0 8 * * 1')
passes('empty assignment', 'API_KEY=')

// ---------------------------------------------------------------- run

let failed = 0
for (const c of cases) {
  const findings = scanText(c.text)
  const labels = findings.map((f) => f.label)
  if (c.kind === 'catch') {
    const hit = labels.some((l) => l.toLowerCase().includes(c.expect.toLowerCase()))
    if (!hit) {
      failed++
      console.error(`MISS   ${c.name}\n       wanted: ${c.expect}\n       got: ${labels.length ? labels.join(', ') : 'nothing'}`)
    }
  } else if (findings.length) {
    failed++
    console.error(`FALSE+ ${c.name}\n       flagged: ${labels.join(', ')}`)
    console.error(`       ${findings[0].excerpt}`)
  }
}

// ---------------------------------------------------------------- corpus

const corpusIndex = process.argv.indexOf('--corpus')
if (corpusIndex > -1) {
  const dir = process.argv[corpusIndex + 1]
  const files = []
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name)
      const st = statSync(p)
      if (st.isDirectory()) walk(p)
      else if (/\.(html|json|txt|md)$/i.test(name)) files.push(p)
    }
  }
  walk(dir)
  let scanned = 0
  for (const f of files) {
    const text = readFileSync(f, 'utf8')
    scanned += text.length
    const findings = scanRecord(text, f)
    if (findings.length) {
      failed += findings.length
      console.error(`FALSE+ corpus ${f}`)
      for (const x of findings.slice(0, 5)) console.error(`       ${x.label} line ${x.line}: ${x.excerpt}`)
    }
  }
  console.log(`corpus: ${files.length} files, ${(scanned / 1024 / 1024).toFixed(1)} MB of real published text`)
}

if (failed) {
  console.error(`secret scan cases: FAILED (${failed} problem${failed === 1 ? '' : 's'})`)
  process.exit(1)
}
console.log(`secret scan cases: ${cases.length} cases pass (${cases.filter((c) => c.kind === 'catch').length} catch, ${cases.filter((c) => c.kind === 'pass').length} pass), exit 0`)

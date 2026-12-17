/**
 * Content secret scan.
 *
 * Why this exists: articles on this site walk through n8n, Make and Zapier
 * workflows, and those walkthroughs legitimately show credentials in
 * screenshots, code samples and env blocks. Content is written straight to the
 * database from the admin forms, so a pasted key never touches git: no commit,
 * no diff, no review, nothing the repository guards can see. It goes public the
 * moment the post or tool is published.
 *
 * So this runs in two places: at publish time in the admin forms (blog actions,
 * tool form) and again over published content in the build
 * (scripts/check-content-secrets.mjs).
 *
 * Two things this has to get right, in this order:
 *
 *   1. Never miss a live credential. A published key is a bill, an outage or a
 *      database takeover.
 *   2. Never cry wolf. A guard that flags the article explaining what an API key
 *      looks like gets switched off within a week, and then it misses the real
 *      one. Placeholders, redactions and the keys that are public by design
 *      (Supabase's anon key) are recognised and passed.
 *
 * When a match is real-looking but the surrounding text is a tutorial, we still
 * block, and say which line it is on so a person decides. We never pass
 * something silently because it "looks like an example": that judgement is the
 * one an attacker benefits from.
 */

// Things that mark a value as a stand-in rather than a credential. Kept
// deliberately narrow: each entry is something no real key contains.
const PLACEHOLDER = new RegExp(
  [
    '\\.\\.\\.', // sk-proj-4fT9...IwA
    '…',
    '\\*{3,}',
    'x{4,}', // sk-xxxxxxxxxxxxxxxx
    'X{4,}',
    '<[^>\\s]{0,40}>', // <your-key>
    '\\{\\{', // {{ $json.apiKey }}
    '\\$\\{', // ${OPENAI_API_KEY}
    '%[A-Z_]{3,}%', // %OPENAI_API_KEY%
    'YOUR[_-]',
    'your[_-]',
    '-your-',
    'yourdomain',
    'example\\.com',
    'placeholder',
    'redacted',
    'REDACTED',
    'process\\.env',
    'import\\.meta\\.env',
    'os\\.environ',
    'dummy',
    'sample[-_]',
    'fake[-_]',
    'abc123',
    '1234567890',
    '0{10,}',
    'A{10,}',
  ].join('|')
)

function entropy(value) {
  if (!value) return 0
  const counts = new Map()
  for (const ch of value) counts.set(ch, (counts.get(ch) || 0) + 1)
  let h = 0
  for (const n of counts.values()) {
    const p = n / value.length
    h -= p * Math.log2(p)
  }
  return h
}

function isPlaceholder(value) {
  if (!value) return true
  return PLACEHOLDER.test(value)
}

function looksRandom(value, minEntropy) {
  if (!value) return false
  if (value.length < 16) return false
  return entropy(value) >= minEntropy
}

function b64ToString(value) {
  // atob in the browser bundle, Buffer in the build script: this module is
  // imported by both.
  if (typeof atob === 'function') return atob(value)
  return Buffer.from(value, 'base64').toString('utf8')
}

function decodeJwtPayload(token) {
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const json = b64ToString(padded)
    const parsed = JSON.parse(json)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

// A JWT is only interesting if it is a credential. Supabase's anon key is a JWT
// that is meant to sit in a browser bundle, and an article about Supabase will
// print one, so it passes. A service_role JWT is the whole database and never
// belongs in content.
function classifyJwt(token) {
  const payload = decodeJwtPayload(token)
  if (payload && payload.role === 'anon') return null
  if (payload && payload.role === 'service_role') {
    return { severity: 'credential', label: 'Supabase service_role key (full database access)' }
  }
  if (payload && typeof payload.role === 'string' && /service|admin|secret|private|root/i.test(payload.role)) {
    return { severity: 'credential', label: `JWT with privileged role "${payload.role}"` }
  }
  return { severity: 'ambiguous', label: 'JSON Web Token (a bearer credential unless it is a throwaway example)' }
}

const WEBHOOK_HOSTS_PLACEHOLDER = /(^|\.)(example|test|your|localhost|127\.0\.0\.1|my|placeholder|yourdomain)\./
// Documentation, help and blog hosts publish webhook guides with example paths.
const DOC_HOST = /(^|\.)(docs|help|support|blog|learn|developer|developers)\./

const RULES = [
  {
    id: 'openai',
    label: 'OpenAI API key',
    // sk-proj- (project), sk-svcacct- (service account), sk-admin-, and the
    // legacy bare sk- keys.
    re: /\bsk-(?!ant-|or-)(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}/g,
    body: (m) => m[0].replace(/^sk-(?:proj-|svcacct-|admin-)?/, ''),
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'anthropic',
    label: 'Anthropic API key',
    re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g,
    body: (m) => m[0].slice(7),
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter API key',
    re: /\bsk-or-v1-[A-Za-z0-9]{32,}/g,
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'supabase-pat',
    label: 'Supabase personal access token',
    re: /\bsbp_[A-Za-z0-9]{32,}/g,
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'github',
    label: 'GitHub token',
    re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/g,
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'google',
    label: 'Google API key',
    re: /\bAIza[0-9A-Za-z_-]{30,}/g,
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'aws',
    label: 'AWS access key ID',
    re: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
    severity: 'credential',
  },
  {
    id: 'slack',
    label: 'Slack token',
    re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g,
    minEntropy: 3.2,
    severity: 'credential',
  },
  {
    id: 'stripe',
    label: 'Stripe live secret key',
    re: /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}/g,
    minEntropy: 3.2,
    severity: 'credential',
  },
  {
    id: 'stripe-webhook',
    label: 'Stripe webhook signing secret',
    re: /\bwhsec_[A-Za-z0-9]{20,}/g,
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'resend',
    label: 'Resend API key',
    re: /\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{16,}/g,
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'sendgrid',
    label: 'SendGrid API key',
    re: /\bSG\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/g,
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'gitlab',
    label: 'GitLab access token',
    re: /\bglpat-[A-Za-z0-9_-]{20,}/g,
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'huggingface',
    label: 'Hugging Face access token',
    re: /\bhf_[A-Za-z0-9]{30,}/g,
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'npm',
    label: 'npm access token',
    re: /\bnpm_[A-Za-z0-9]{30,}/g,
    minEntropy: 3.4,
    severity: 'credential',
  },
  {
    id: 'private-key',
    label: 'Private key (PEM block)',
    re: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/g,
    severity: 'credential',
  },
  {
    id: 'slack-webhook',
    label: 'Slack incoming webhook URL',
    re: /https:\/\/hooks\.slack\.com\/services\/[A-Z0-9]{6,}\/[A-Z0-9]{6,}\/[A-Za-z0-9]{20,}/g,
    severity: 'credential',
  },
  {
    id: 'discord-webhook',
    label: 'Discord webhook URL',
    re: /https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\d{15,}\/[A-Za-z0-9_-]{40,}/g,
    severity: 'credential',
  },
  {
    id: 'zapier-webhook',
    label: 'Zapier catch hook URL (anyone holding it can fire the Zap)',
    re: /https:\/\/hooks\.zapier\.com\/hooks\/catch\/\d{3,}\/[A-Za-z0-9_-]{6,}/g,
    severity: 'credential',
  },
  {
    id: 'make-webhook',
    label: 'Make webhook URL (anyone holding it can fire the scenario)',
    re: /https:\/\/hook\.[a-z0-9-]+\.make\.com\/[A-Za-z0-9]{6,}/g,
    severity: 'credential',
  },
  {
    id: 'n8n-webhook',
    label: 'n8n webhook URL (anyone holding it can run the workflow)',
    re: /https:\/\/[a-z0-9.-]+\.n8n\.cloud\/webhook(?:-test)?\/[A-Za-z0-9-]{6,}/g,
    severity: 'credential',
  },
  {
    id: 'generic-webhook',
    label: 'Webhook URL (anyone holding it can trigger the receiver)',
    // Any other host whose path is a long webhook token. Doc links
    // (/webhooks/creating-a-webhook) and placeholder hosts are the common false
    // positives, so the token has to look like a token: digits and letters, no
    // dash-joined English words.
    re: /https?:\/\/[^\s"'<>)]+\/webhooks?\/([A-Za-z0-9_-]{12,})/g,
    guard: (m) => {
      const host = m[0].replace(/^https?:\/\//, '').split('/')[0]
      if (DOC_HOST.test(host)) return false
      const token = m[1]
      if (!/[0-9]/.test(token)) return false
      if (!/[A-Za-z]/.test(token)) return false
      return entropy(token) >= 3.4
    },
    severity: 'credential',
  },
  {
    id: 'basic-auth-url',
    label: 'URL carrying a username and password',
    re: /\b(?:https?|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp|ftp):\/\/[^\s/:@]+:[^\s/@]{3,}@[^\s/]+/g,
    guard: (m) => !DOC_HOST.test(m[0].replace(/^[a-z+]+:\/\//, '').split('/')[0]),
    severity: 'credential',
  },
]

// A key-shaped value assigned to a secret-shaped name: OPENAI_API_KEY=..., token:
// "...", password = "...". Ambiguous by nature, so it blocks and asks a person.
const ASSIGNMENT =
  /(?:^|[\s"'`(>])([A-Za-z][A-Za-z0-9_]{2,40})\s*[:=]\s*["'`]?([A-Za-z0-9_\-./+=]{16,})["'`]?/g
const SECRET_NAME = /(KEY|SECRET|TOKEN|PASSWORD|PASSWD|PWD|CREDENTIAL|PRIVATE|DSN|CONNECTION)/i
const PUBLIC_NAME =
  /(_URL|_URI|_ENDPOINT|_HOST|_SITE|_REGION|_ID|_NAME|_EMAIL|_PATH|PUBLIC_KEY|_PREFIX|_TYPE|_MODE|_LIMIT)$/i

const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g

function lineOf(text, index) {
  let line = 1
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++
  }
  return line
}

function redact(raw) {
  const s = String(raw)
  if (s.length <= 12) return s
  return `${s.slice(0, 10)}…${s.slice(-4)} (${s.length} chars)`
}

// Content is stored as HTML and often arrives as one long line, so a line
// number alone does not help an editor find a 5,000-word post's fourth
// paragraph. The nearest heading above the match does.
const HEADING_RE = /<h([1-4])\b[^>]*>([\s\S]{1,200}?)<\/h\1>/gi

function sectionOf(text, index) {
  if (!/<[a-z][\s\S]*>/i.test(text.slice(0, 400))) return ''
  HEADING_RE.lastIndex = 0
  let m
  let last = ''
  while ((m = HEADING_RE.exec(text)) !== null) {
    if (m.index > index) break
    last = m[2].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
  }
  return last.length > 70 ? `${last.slice(0, 70)}…` : last
}

function excerpt(text, index, length) {
  const from = Math.max(0, index - 40)
  const to = Math.min(text.length, index + length + 40)
  const before = text.slice(from, index)
  const after = text.slice(index + length, to)
  const raw = text.slice(index, index + length)
  const flat = (s) => s.replace(/\s+/g, ' ')
  return `${from > 0 ? '…' : ''}${flat(before)}[${redact(raw)}]${flat(after)}${to < text.length ? '…' : ''}`.trim()
}

/**
 * Scan one string.
 *
 * @param {string} text
 * @param {{ where?: string, field?: string }} [context] used only in the returned findings
 * @returns {Array<{where:string, field:string, line:number, severity:'credential'|'ambiguous', label:string, match:string, excerpt:string}>}
 */
export function scanText(text, context = {}) {
  const findings = []
  if (!text || typeof text !== 'string') return findings
  const where = context.where || ''
  const field = context.field || ''
  const claimed = [] // [start, end) ranges already reported, so one key is one finding

  const overlaps = (start, end) => claimed.some(([s, e]) => start < e && end > s)

  const push = (index, length, severity, label) => {
    if (overlaps(index, index + length)) return
    claimed.push([index, index + length])
    findings.push({
      where,
      field,
      line: lineOf(text, index),
      section: sectionOf(text, index),
      severity,
      label,
      match: redact(text.slice(index, index + length)),
      excerpt: excerpt(text, index, length),
    })
  }

  for (const rule of RULES) {
    const re = new RegExp(rule.re.source, rule.re.flags.includes('g') ? rule.re.flags : `${rule.re.flags}g`)
    let m
    while ((m = re.exec(text)) !== null) {
      const raw = m[0]
      if (re.lastIndex === m.index) re.lastIndex++
      if (overlaps(m.index, m.index + raw.length)) continue

      // Documentation placeholders pass.
      if (isPlaceholder(raw)) continue
      const body = rule.body ? rule.body(m) : raw
      if (rule.minEntropy && !looksRandom(body, rule.minEntropy)) continue

      // A webhook on a documentation host, or with a placeholder path, passes.
      if (rule.id === 'generic-webhook') {
        const host = raw.replace(/^https?:\/\//, '').split('/')[0]
        if (WEBHOOK_HOSTS_PLACEHOLDER.test(host)) continue
      }
      if (rule.guard && !rule.guard(m)) continue

      push(m.index, raw.length, rule.severity, rule.label)
    }
  }

  // JWTs need their payload read, so they are not a plain regex rule.
  {
    const re = new RegExp(JWT_RE.source, 'g')
    let m
    while ((m = re.exec(text)) !== null) {
      const raw = m[0]
      if (re.lastIndex === m.index) re.lastIndex++
      if (overlaps(m.index, m.index + raw.length)) continue
      if (isPlaceholder(raw)) continue
      const verdict = classifyJwt(raw)
      if (!verdict) continue // Supabase anon key: public by design
      push(m.index, raw.length, verdict.severity, verdict.label)
    }
  }

  // NAME=value assignments for secret-shaped names.
  {
    const re = new RegExp(ASSIGNMENT.source, 'g')
    let m
    while ((m = re.exec(text)) !== null) {
      const name = m[1]
      const value = m[2]
      if (re.lastIndex === m.index) re.lastIndex++
      if (overlaps(m.index, m.index + m[0].length)) continue
      if (!SECRET_NAME.test(name)) continue
      if (PUBLIC_NAME.test(name)) continue
      if (isPlaceholder(value)) continue
      if (value.startsWith('http')) continue // a URL is handled by the URL rules
      // An anon key is public by design; the JWT rule has already judged it.
      if (/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(value) && !classifyJwt(value)) continue
      if (!looksRandom(value, 3.0)) continue
      push(m.index + m[0].indexOf(value), value.length, 'ambiguous', `Value assigned to ${name}`)
    }
  }

  return findings.sort((a, b) => a.line - b.line)
}

/**
 * Scan every string value in a record, however deeply nested, so a key cannot
 * hide in a JSON column (review_sections, faqs, content_blocks, tags).
 */
export function scanRecord(record, where) {
  const findings = []
  const walk = (value, path) => {
    if (value == null) return
    if (typeof value === 'string') {
      for (const f of scanText(value, { where, field: path })) findings.push(f)
      return
    }
    if (Array.isArray(value)) {
      value.forEach((v, i) => walk(v, `${path}[${i}]`))
      return
    }
    if (typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k)
    }
  }
  walk(record, '')
  return findings
}

export function formatFindings(findings) {
  return findings
    .map((f) => {
      const where = [f.where, f.field].filter(Boolean).join(' · ')
      const tag = f.severity === 'credential' ? 'CREDENTIAL' : 'CHECK BY HAND'
      const place = [f.line ? `line ${f.line}` : '', f.section ? `in "${f.section}"` : ''].filter(Boolean).join(' ')
      return (
        `  ${tag}  ${where}${place ? `  ${place}` : ''}\n` +
        `    ${f.label}: ${f.match}\n` +
        `    ${f.excerpt}`
      )
    })
    .join('\n')
}

export const __test = { entropy, isPlaceholder, decodeJwtPayload, classifyJwt }

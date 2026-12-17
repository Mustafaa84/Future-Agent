import { scanRecord } from '@/lib/secret-scan.mjs'

/**
 * The message an editor sees when a save would publish a live credential.
 *
 * The detector is src/lib/secret-scan.mjs. This is the one place the wording
 * lives, so the blog form, the tool form and the repeater actions all say the
 * same thing.
 *
 * Returns null when there is nothing to report.
 */
export function credentialMessage(value: unknown, where: string): string | null {
  const findings = scanRecord(value, where)
  if (!findings.length) return null

  const first = findings[0]
  const more = findings.length > 1 ? ` (and ${findings.length - 1} more)` : ''
  const place = [
    first.field ? `in ${first.field}` : '',
    first.line ? `line ${first.line}` : '',
    first.section ? `under "${first.section}"` : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    `Save blocked: this looks like a live credential${place ? ` ${place}` : ''}: ${first.label} ${first.match}${more}. ` +
    'Replace it with a placeholder such as sk-proj-your-key or {{ $json.webhookUrl }}. ' +
    'If the key was ever real, revoke it as well: deleting it here does not unshare it.'
  )
}

/**
 * Block a save that would publish a live credential.
 *
 * Throws, because the repeater actions surface a thrown error to the editor the
 * same way they already do for a database error, and a failed save must never
 * look like a successful one.
 */
export function assertNoCredential(value: unknown, where: string) {
  const message = credentialMessage(value, where)
  if (message) throw new Error(message)
}

/** Turn a submitted form into a plain object the scanner can walk. */
export function formFields(formData: FormData): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const [name, value] of formData.entries()) {
    if (typeof value === 'string') fields[name] = value
  }
  return fields
}

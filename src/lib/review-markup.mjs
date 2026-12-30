/**
 * Review text is plain text, and the page escapes it. This finds the one paste
 * that betrays the writer's expectation of it.
 *
 * A review body is rendered by ReviewParagraphs, which escapes everything and
 * then links two shapes only: a bare path on this site, and [anchor text](url).
 * Nothing else becomes markup, by design - the escaping is what keeps a body
 * from breaking the page. So an anchor pasted from a draft renders as the
 * characters of the tag, and the writer who expected a link ships tag soup.
 *
 * The consequence is worse than a broken link, and whoever reads the refusal
 * should know it: a bare URL is always linked, so a pasted <a href="https://x">
 * puts a clickable URL in the middle of the visible tag. The reader gets a link
 * that looks like debris. That is why this refuses the save instead of leaving
 * the writer to find it on a live page.
 *
 * The detector is a tag shape, not a "<" character. Prose contains comparison
 * signs - "under <5 minutes", "cost < $20", "n8n < Zapier" - and a guard that
 * refuses those would be turned off within a week.
 */

// An opening or closing tag: <a ...>, <a>, </a>, <script>, <div class="x">.
// A "<" followed by a letter and eventually a ">" is the shape; "< 5" and
// "x < y" are not.
const TAG = /<\/?[a-z][a-z0-9:-]*(\s[^<>]*)?\/?>/i

/** The first tag-shaped run in a string, or null. */
export function findMarkupTag(text) {
  if (typeof text !== 'string') return null
  const match = TAG.exec(text)
  return match ? match[0] : null
}

/**
 * Walk a value for strings and return the first tag-shaped one.
 * Accepts a string, an object of fields, or an array of them, so a form that
 * saves a whole section in one call can pass the object it already has.
 */
export function findMarkupIn(value, path = '') {
  if (typeof value === 'string') {
    const tag = findMarkupTag(value)
    return tag ? { tag, path } : null
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const found = findMarkupIn(value[i], path ? `${path}[${i}]` : `[${i}]`)
      if (found) return found
    }
    return null
  }
  if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      const found = findMarkupIn(inner, path ? `${path}.${key}` : key)
      if (found) return found
    }
  }
  return null
}

/**
 * The message an editor sees when a save would publish a raw tag in review text.
 * Returns null when there is nothing to report.
 */
export function markupMessage(value, where) {
  const found = findMarkupIn(value)
  if (!found) return null

  const at = found.path ? ` in ${found.path}` : ''
  return (
    `Save blocked: ${where} contains a raw HTML tag${at}: ${found.tag}. ` +
    'Review text is plain text and the page escapes it, so a tag never renders as markup - the reader would see the tag itself. ' +
    'Write a link as [anchor text](/path) or [anchor text](https://host/page), and a bare /path is linked too. ' +
    'A bare URL inside a pasted tag is still linked, so a reader sees the tag with a clickable URL in the middle of it.'
  )
}

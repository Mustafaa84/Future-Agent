import sanitize from 'sanitize-html'

/**
 * Secure HTML whitelist for blog content.
 * Uses sanitize-html, which runs on the server with no DOM/jsdom dependency.
 */
const ALLOWED_TAGS = [
    // Structure
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'div', 'span', 'section', 'article',
    'br', 'hr',
    // Lists
    'ul', 'ol', 'li',
    // Formatting
    'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'small', 'sub', 'sup',
    'blockquote', 'pre', 'code',
    // Links & media
    'a', 'img',
    // Figures
    'figure', 'figcaption',
    // Tables
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
    // Data block for the comparison widget - see COMPARISON_* below. Every other
    // script tag is discarded together with its contents.
    'script',
]

const ALLOWED_ATTR = [
    // Global
    'class', 'id', 'style',
    // Links
    'href', 'target', 'rel',
    // Images
    'src', 'alt', 'width', 'height', 'loading',
    // Tables
    'colspan', 'rowspan', 'scope',
]

/**
 * The comparison widget stores its data in one inline JSON block inside the post
 * body, and the post page reads it with an exact-string regex:
 *
 *   <script type="application/json" id="comparison-data">{...}</script>
 *
 * That is the only script this sanitizer keeps. A script tag survives only when
 * its type is application/json, its id is comparison-data, and its text is valid
 * JSON. Anything else is dropped with its contents.
 */
const COMPARISON_SCRIPT_TYPE = 'application/json'
const COMPARISON_SCRIPT_ID = 'comparison-data'
const CLOSE_TAG = '</script'

function parseTagAttributes(rawAttributes: string): Record<string, string> {
    const attrs: Record<string, string> = {}
    const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g
    let match: RegExpExecArray | null
    while ((match = pattern.exec(rawAttributes)) !== null) {
        const value = match[2] ?? match[3] ?? match[4] ?? ''
        attrs[match[1].toLowerCase()] = value
    }
    return attrs
}

function isComparisonDataTag(attrs: Record<string, string | undefined>): boolean {
    return (
        attrs.type === COMPARISON_SCRIPT_TYPE && attrs.id === COMPARISON_SCRIPT_ID
    )
}

function parsesAsJson(text: string): boolean {
    try {
        JSON.parse(text)
        return true
    } catch {
        return false
    }
}

/**
 * Drop malformed comparison-data blocks before sanitizing.
 *
 * A block whose text is not valid JSON is rejected whole rather than repaired. That
 * includes the case where the text contains the sequence "</script": the browser
 * ends the block there, so the rest of what was meant to be data would otherwise
 * land in the page as live HTML. When that happens the whole intended block is
 * removed, not just the part before the cut.
 */
function stripMalformedComparisonBlocks(html: string): string {
    const lower = html.toLowerCase()
    let result = ''
    let cursor = 0

    while (true) {
        const open = lower.indexOf('<script', cursor)
        if (open === -1) {
            result += html.slice(cursor)
            break
        }
        const openEnd = html.indexOf('>', open)
        if (openEnd === -1) {
            result += html.slice(cursor)
            break
        }

        const attrs = parseTagAttributes(html.slice(open + '<script'.length, openEnd))
        if (!isComparisonDataTag(attrs)) {
            result += html.slice(cursor, openEnd + 1)
            cursor = openEnd + 1
            continue
        }

        const close = lower.indexOf(CLOSE_TAG, openEnd + 1)
        if (close === -1) {
            // Unterminated block: reject everything from the opening tag on.
            result += html.slice(cursor, open)
            break
        }
        const closeEnd = html.indexOf('>', close)
        const closeEndAt = closeEnd === -1 ? html.length : closeEnd + 1
        const text = html.slice(openEnd + 1, close)

        if (!text.includes(CLOSE_TAG) && parsesAsJson(text)) {
            result += html.slice(cursor, closeEndAt)
            cursor = closeEndAt
            continue
        }

        // The block was cut short by an embedded "</script": if completing it with
        // what follows produces valid JSON, the author meant one block, so reject
        // the whole thing rather than leaving the tail behind as markup.
        const nextClose = lower.indexOf(CLOSE_TAG, closeEndAt)
        if (nextClose !== -1) {
            const nextCloseEnd = html.indexOf('>', nextClose)
            const nextCloseEndAt = nextCloseEnd === -1 ? html.length : nextCloseEnd + 1
            const completed = text + html.slice(close, nextClose)
            if (parsesAsJson(completed)) {
                result += html.slice(cursor, open)
                cursor = nextCloseEndAt
                continue
            }
        }

        result += html.slice(cursor, open)
        cursor = closeEndAt
    }

    return result
}

/**
 * Sanitize rich HTML content (blog posts, tool descriptions).
 * Strips scripts, event handlers and javascript: URLs, keeping only the
 * comparison widget's JSON data block.
 */
export function sanitizeHtml(html: string): string {
    if (!html) return ''

    return sanitize(stripMalformedComparisonBlocks(html), {
        allowedTags: ALLOWED_TAGS,
        allowedAttributes: {
            '*': ALLOWED_ATTR,
            script: ['type', 'id'],
        },
        allowedSchemes: ['http', 'https', 'mailto', 'tel'],
        allowedSchemesByTag: {
            img: ['http', 'https'],
        },
        allowProtocolRelative: false,
        disallowedTagsMode: 'discard',
        // 'script' is in allowedTags on purpose, but only the JSON data block above
        // can reach the output: exclusiveFilter drops every other script tag and its
        // contents. Executable script never survives.
        allowVulnerableTags: true,
        exclusiveFilter: (frame) => {
            if (frame.tag !== 'script') return false
            if (!isComparisonDataTag(frame.attribs ?? {})) return true
            const text = frame.text ?? ''
            if (text.includes(CLOSE_TAG)) return true
            return !parsesAsJson(text)
        },
    })
}

/**
 * Strip ALL HTML tags - use for plain-text fields like comments, names, emails.
 */
export function sanitizeText(input: string): string {
    if (!input) return ''
    return sanitize(input, { allowedTags: [], allowedAttributes: {} }).trim()
}

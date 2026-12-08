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
 * Sanitize rich HTML content (blog posts, tool descriptions).
 * Strips scripts, event handlers and javascript: URLs.
 */
export function sanitizeHtml(html: string): string {
    if (!html) return ''

    return sanitize(html, {
        allowedTags: ALLOWED_TAGS,
        allowedAttributes: {
            '*': ALLOWED_ATTR,
        },
        allowedSchemes: ['http', 'https', 'mailto', 'tel'],
        allowedSchemesByTag: {
            img: ['http', 'https'],
        },
        allowProtocolRelative: false,
        disallowedTagsMode: 'discard',
    })
}

/**
 * Strip ALL HTML tags - use for plain-text fields like comments, names, emails.
 */
export function sanitizeText(input: string): string {
    if (!input) return ''
    return sanitize(input, { allowedTags: [], allowedAttributes: {} }).trim()
}

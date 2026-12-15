// Cloudflare's Email Address Obfuscation rewrites every plain address in the
// HTML into a /cdn-cgi/l/email-protection link, which is decoded by a script.
// A reader with JavaScript off, and a crawler, therefore sees "[email protected]"
// instead of the address. Cloudflare leaves anything between these two comments
// alone, so the zone-wide setting stays on for every other address on the site.

export const CONTACT_EMAIL = 'info@futureagent.net'

export default function EmailLink({
  className,
  label = CONTACT_EMAIL,
}: {
  className?: string
  label?: string
}) {
  const html = [
    '<!--email_off-->',
    `<a href="mailto:${CONTACT_EMAIL}"${className ? ` class="${className}"` : ''}>${label}</a>`,
    '<!--/email_off-->',
  ].join('')

  return <span dangerouslySetInnerHTML={{ __html: html }} />
}

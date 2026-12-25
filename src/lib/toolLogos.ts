// Local, self-hosted brand marks for the tools in the directory.
// Each file is the vendor's own icon, downloaded from the vendor's domain and
// normalised to a 256x256 tile in /public/logos. Keyed by tool slug.
//
// Two entries are as large as the vendor allows, not as large as 256:
//   grok-build  xAI publishes no separate Grok Build mark, so this is the Grok
//               app icon from the App Store listing (seller X Corp.), 1024px
//               downscaled to 256. The tool keeps "(formerly Cursor)" in its name
//               so a reader who came for Cursor still knows what they are on.
//   kit         180px is the ceiling: the brand page offers wordmarks only, and a
//               wordmark is unreadable at the 40px card. 180 rather than 256 is a
//               limit of the source, not an oversight.
// A record whose logo is a path here cannot be changed from the admin: the file
// wins. Replace the file and keep the name, or the record's own logo shows again.
export const TOOL_LOGOS: Record<string, string> = {
  'autogpt': '/logos/autogpt.png',
  'bolt-new': '/logos/bolt-new.png',
  'chatgpt': '/logos/chatgpt.png',
  'claude-ai': '/logos/claude-ai.png',
  'customgptai': '/logos/customgptai.png',
  'fireflies-ai': '/logos/fireflies-ai.png',
  'github-copilot': '/logos/github-copilot.png',
  'google-gemini': '/logos/google-gemini.png',
  'grok-build': '/logos/grok-build.png',
  'lovable': '/logos/lovable.png',
  'make-com': '/logos/make-com.png',
  'manus-ai': '/logos/manus-ai.png',
  'meta-ai': '/logos/meta-ai.png',
  'microsoft-copilot': '/logos/microsoft-copilot.png',
  'n8n': '/logos/n8n.png',
  'open-claw': '/logos/open-claw.png',
  'perplexity-ai': '/logos/perplexity-ai.png',
  'replit': '/logos/replit.png',
  'zapier': '/logos/zapier.png',
}

/**
 * Resolve the avatar for a tool: the self-hosted brand mark when we have one,
 * otherwise whatever the database holds (an emoji, or a legacy remote URL).
 */
export function toolLogoSrc(slug?: string | null, dbLogo?: string | null): string | null {
  if (slug && TOOL_LOGOS[slug]) return TOOL_LOGOS[slug]
  return dbLogo ?? null
}

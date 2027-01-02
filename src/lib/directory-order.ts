// The order the directory opens in.
//
// Newest-first opened /tools on whatever was published last, which was the
// voice tools and a meeting recorder: the newest review, not the one a reader
// arrived for. A curated order is the front door now, led by the assistants
// people search for and the platforms with the most substance behind the
// review. `featured` stays a homepage flag; it does not order this page.
//
// A tool missing from this list still appears, after the listed ones and
// newest-first among themselves, so publishing a tool never hides it.
export const DIRECTORY_ORDER: readonly string[] = [
  // Assistants people arrive looking for.
  'chatgpt',
  'claude-ai',
  'google-gemini',
  'perplexity-ai',
  'microsoft-copilot',
  'meta-ai',
  // Automation platforms, led by the calculator: it is the one page a reader
  // with a volume in mind can use before choosing anything.
  'automation-cost-calculator',
  'ai-tool-pricing-index',
  'n8n',
  'zapier',
  'make-com',
  // Code.
  'github-copilot',
  'lovable',
  'bolt-new',
  'replit',
  // Marketing and voice.
  'elevenlabs',
  'murf',
  'se-ranking',
  'kit',
  // Agents.
  'manus-ai',
  'open-claw',
  'fireflies-ai',
  'customgptai',
  'autogpt',
  'grok-build',
  'pabbly-connect',
]

const UNLISTED = 1000

export function directoryRank(slug: string | null | undefined): number {
  if (!slug) return UNLISTED
  const index = DIRECTORY_ORDER.indexOf(slug)
  return index === -1 ? UNLISTED : index
}

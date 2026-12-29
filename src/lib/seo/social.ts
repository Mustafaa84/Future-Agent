import type { Metadata } from 'next'

/**
 * One place for a page's share card.
 *
 * Why this exists. On 29 December the nightly audit found the frozen month page
 * of the pricing index carrying a description and nothing else: no og:title, no
 * og:image, no twitter tags, so sharing it anywhere rendered a bare URL. The
 * root layout now carries the site defaults, but Next replaces a route's
 * openGraph object wholesale rather than merging it with the parent's, so a
 * route that sets its own block loses the inherited image unless it sets one.
 * This function is that block, with the default image baked in, so a new route
 * cannot forget it.
 */
export const DEFAULT_OG_IMAGE = {
  url: '/og-image.jpg',
  width: 1200,
  height: 630,
  alt: 'Future Agent - AI tool pricing you can cite',
}

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

export function socialMetadata({
  title,
  description,
  path,
  image = DEFAULT_OG_IMAGE,
}: {
  title: string
  description: string
  path: string
  image?: typeof DEFAULT_OG_IMAGE
}): Pick<Metadata, 'openGraph' | 'twitter' | 'alternates'> {
  const url = `${SITE_URL}${path}`
  return {
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: 'Future Agent',
      locale: 'en_US',
      type: 'article',
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image.url],
    },
  }
}

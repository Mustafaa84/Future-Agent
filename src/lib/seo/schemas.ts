const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

// Organization Schema
export const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Future Agent',
  url: siteUrl,
  logo: `${siteUrl}/icon.svg`,
  description: 'Discover and compare the best AI tools for your business',
}

// Website Schema
export const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Future Agent',
  url: siteUrl,
  description: 'Discover and compare the best AI tools for your business',
  potentialAction: {
    '@type': 'SearchAction',
    target: {
      '@type': 'EntryPoint',
      urlTemplate: `${siteUrl}/tools?search={search_term_string}`,
    },
    'query-input': 'required name=search_term_string',
  },
}

// Breadcrumb Schema Generator
export function generateBreadcrumbSchema(
  items: { name: string; url: string }[]
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  }
}

// Article Schema Generator
export function generateArticleSchema({
  title,
  description,
  url,
  image,
  datePublished,
  dateModified,
  author = 'Future Agent Team',
}: {
  title: string
  description: string
  url: string
  image: string
  datePublished: string
  dateModified?: string
  author?: string
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description: description,
    image: image,
    datePublished: datePublished,
    dateModified: dateModified || datePublished,
    author: {
      '@type': 'Person',
      name: author,
    },
    publisher: {
      '@type': 'Organization',
      name: 'Future Agent',
      logo: {
        '@type': 'ImageObject',
        url: `${siteUrl}/icon.svg`,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
  }
}

interface ProductSchema {
  '@context': string
  '@type': string
  name: string
  description: string
  image: string
  url: string
  applicationCategory: string
  operatingSystem: string
  offers?: {
    '@type': string
    price: number
    priceCurrency: string
    availability: string
  }
  dateModified?: string
  featureList?: string[]
  aggregateRating?: {
    '@type': string
    ratingValue: number
    reviewCount: number
    bestRating: number
    worstRating: number
  }
}

// Product/Tool Schema Generator
export function generateProductSchema({
  name,
  description,
  image,
  url,
  price,
  priceCurrency = 'USD',
  availability = 'InStock',
  features = [],
  dateModified,
  aggregateRating,
}: {
  name: string
  description: string
  image: string
  url: string
  price?: number
  priceCurrency?: string
  availability?: string
  features?: string[]
  dateModified?: string
  // Pass this only when the site really has enough approved ratings to average.
  aggregateRating?: { ratingValue: number; reviewCount: number }
}): ProductSchema {
  const schema: ProductSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: name,
    description: description,
    image: image,
    url: url,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
  }

  if (dateModified) {
    schema.dateModified = dateModified
  }

  if (price) {
    schema.offers = {
      '@type': 'Offer',
      price: price,
      priceCurrency: priceCurrency,
      availability: `https://schema.org/${availability}`,
    }
  }

  if (features.length > 0) {
    schema.featureList = features
  }

  if (aggregateRating && aggregateRating.reviewCount > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: aggregateRating.ratingValue,
      reviewCount: aggregateRating.reviewCount,
      bestRating: 5,
      worstRating: 1,
    }
  }

  return schema
}

// FAQ Schema Generator
export function generateFAQSchema(
  faqs: { question: string; answer: string }[]
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  }
}

// Strip tags and decode the handful of entities the editor produces.
function stripTags(value: string): string {
  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&mdash;/g, ' - ')
    .replace(/&ndash;/g, ' - ')
    .replace(/&rsquo;/g, "'")
    .replace(/&lsquo;/g, "'")
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

// Pull question/answer pairs out of a post's own FAQ section.
// The body HTML is sanitized on save, so schema has to be derived from the
// stored content at render time instead of being embedded as a script tag.
//
// Two rules keep the markup honest. The section may be headed "Questions",
// "FAQ", "FAQs" or "Frequently Asked Questions", because that is how the posts
// actually title it. And a pair only becomes schema when both its question and
// its answer can be found in the text the page renders: a Q&A that sits in a
// script, a style block or anything else that strips away never reaches a
// reader, and markup that does not match what is visible is exactly what
// Google's structured data policy forbids.
export function extractFaqsFromHtml(html: string): { question: string; answer: string }[] {
  if (!html) return []

  const renderedText = stripTags(
    html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  )

  const headings = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)]
  const faqHeading = headings.find((match) =>
    /^(frequently asked questions|faqs?|questions)$/i.test(stripTags(match[1]))
  )
  if (!faqHeading || faqHeading.index === undefined) return []

  const sectionStart = faqHeading.index + faqHeading[0].length
  const nextHeading = headings.find(
    (match) => match.index !== undefined && match.index > sectionStart
  )
  const section = html.slice(
    sectionStart,
    nextHeading && nextHeading.index !== undefined ? nextHeading.index : html.length
  )

  const pairs = [...section.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/gi)]

  return pairs
    .map((match) => ({
      question: stripTags(match[1]),
      answer: stripTags(match[2]),
    }))
    .filter(
      (faq) =>
        faq.question.length > 3 &&
        faq.answer.length > 20 &&
        renderedText.includes(faq.question) &&
        renderedText.includes(faq.answer)
    )
    .slice(0, 15)
}

// How-To Schema Generator
export function generateHowToSchema({
  name,
  description,
  steps,
  totalTime,
}: {
  name: string
  description: string
  steps: { name: string; text: string }[]
  totalTime?: string
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: name,
    description: description,
    totalTime: totalTime,
    step: steps.map((step, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      name: step.name,
      text: step.text,
    })),
  }
}

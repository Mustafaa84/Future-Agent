import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      // ✅ LOCALHOST (dev)
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '3000',
        pathname: '/**',
      },
      // ✅ UNSPLASH
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'plus.unsplash.com',
        pathname: '/**',
      },
      // ✅ iSTOCKPHOTO (Perplexity images)
      {
        protocol: 'https',
        hostname: 'media.istockphoto.com',
        pathname: '/**',
      },
      // ✅ OpenAI CDN
      {
        protocol: 'https',
        hostname: 'cdn.openai.com',
        pathname: '/**',
      },
      // ✅ Supabase Storage (for uploaded images)
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/**',
      },
      // ✅ Images served from this site's own /public folder (post images stored as absolute URLs)
      {
        protocol: 'https',
        hostname: 'futureagent.net',
        pathname: '/**',
      },
      // ✅ Common image CDNs
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'i.imgur.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'smartremotegigs.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'upload.wikimedia.org',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'placehold.co',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'nativeorange.ai',
        pathname: '/**',
      },
      // ✅ Winfomi (External Image Source)
      {
        protocol: 'https',
        hostname: 'www.winfomi.com',
        pathname: '/**',
      },
    ],
  },
  async redirects() {
    return [
      // CustomGPT.ai was re-slugged by the admin form (dots are stripped).
      // Keep the old URL alive for links and for the sitemap entries already indexed.
      {
        source: '/tools/customgpt-ai',
        destination: '/tools/customgptai',
        permanent: true,
      },
      // A tool review lives on the tool page. The blog post that used to carry
      // this one is unpublished, and this keeps every existing link and search
      // result landing on the single URL that holds the review.
      {
        source: '/blog/fireflies-ai-review',
        destination: '/tools/fireflies-ai',
        statusCode: 301,
      },
      // The Pabbly review lives on its tool page; the blog URL keeps working.
      {
        source: '/blog/pabbly-connect-review',
        destination: '/tools/pabbly-connect',
        statusCode: 301,
      },
      // The Kit review lives on its tool page; the blog URL keeps working.
      {
        source: '/blog/kit-review',
        destination: '/tools/kit',
        statusCode: 301,
      },
      // The Muse review lives on its tool page for the same reason the Kit one
      // does: one tool, one canonical page, so the review and the tool page do
      // not compete for the same queries. This went live only once the tool page
      // printed the full review: a 301 to a page without it would have been worse
      // for a reader than no redirect at all.
      {
        source: '/blog/muse-by-meta-review',
        destination: '/tools/muse-ai',
        statusCode: 301,
      },
      // The tool was briefly published under the slug "muse" before settling on
      // "muse-ai". The row is deleted, so this catches any link already made to
      // the old address instead of answering 404.
      {
        source: '/tools/muse',
        destination: '/tools/muse-ai',
        statusCode: 301,
      },
      // The Cursor record is now Grok Build. Old links and search results keep
      // working. statusCode is set explicitly because `permanent: true` answers
      // 308, and a plain 301 is what was asked for here.
      {
        source: '/tools/cursor',
        destination: '/tools/grok-build',
        statusCode: 301,
      },
      // Affiliate slugs now match the tool slugs, so /go/<tool> is the one name
      // per tool. These keep every link ever published to the old /go/ paths
      // working; the query string is carried through, so tracking parameters
      // survive the hop.
      {
        source: '/go/cursor',
        destination: '/go/grok-build',
        statusCode: 301,
      },
      {
        source: '/go/customgpt-ai',
        destination: '/go/customgptai',
        statusCode: 301,
      },
      // /go/openclaw (no hyphen) has been requested and 404ed: the affiliate
      // slug is open-claw. Send the old spelling to the real redirect.
      {
        source: '/go/openclaw',
        destination: '/go/open-claw',
        statusCode: 301,
      },
      // The Cursor article was re-slugged when the product became Grok Build.
      // A permanent 301 keeps every indexed URL and every inbound link alive.
      {
        source: '/blog/what-is-cursor-ide',
        destination: '/blog/what-is-grok-build',
        statusCode: 301,
      },
      // This post is a current-model comparison now, not a 3.5-era one. The slug
      // still said 3-5, so it moved; the old URL 301s.
      {
        source: '/blog/chatgpt-vs-claude-3-5-comparison',
        destination: '/blog/chatgpt-vs-claude-comparison',
        statusCode: 301,
      },
      // Last URL on the site still naming the old product. The post itself is
      // already about Grok Build, so only the path moves; the old one 301s.
      {
        source: '/blog/github-copilot-vs-cursor-the-ultimate-code-editor-showdown',
        destination: '/blog/github-copilot-vs-grok-build',
        statusCode: 301,
      },
      {
        source: '/blog/how-to-build-professional-automation-n8n',
        destination: '/blog/how-to-build-professional-automation-with-n8n',
        statusCode: 301,
      },
      // Old comparison URL found in Search Console.
      {
        source: '/blog/n8n-vs-zapier-automation-comparison',
        destination: '/blog/n8n-vs-zapier',
        statusCode: 301,
      },
      // Dead URL that Search Console has seen impressions for: there is no post
      // with this slug, so send it to the real small-business automation page.
      {
        source: '/blog/best-ai-automation-small-business',
        destination: '/blog/best-ai-automation-tools-small-business',
        statusCode: 301,
      },
    ]
  },
}

export default nextConfig

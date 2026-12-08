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
    ]
  },
}

export default nextConfig

import ContactFormClient from '@/components/ContactFormClient'
import { Metadata } from 'next'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

export const metadata: Metadata = {
  title: 'Contact Us | Future Agent',
  description:
    "Get in touch with Future Agent. We're here to help you find the perfect AI tools for your needs.",
  alternates: {
    canonical: `${siteUrl}/contact`,
  },
  openGraph: {
    title: 'Contact Us | Future Agent',
    description:
      "Get in touch with Future Agent. We're here to help you find the perfect AI tools for your needs.",
    url: `${siteUrl}/contact`,
    siteName: 'Future Agent',
    images: [{ url: `${siteUrl}/og-image.jpg`, width: 1200, height: 630, alt: 'Contact Future Agent' }],
    locale: 'en_US',
    type: 'website',
  },
}

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Header Section */}
        <div className="text-center mb-12">
          <h1 className="text-4xl md:text-5xl font-bold text-white mb-4">
            Get in Touch
          </h1>
          <p className="text-lg text-slate-400 max-w-2xl mx-auto">
            Have questions about AI tools? Need help choosing the right
            solution? We&apos;re here to help you navigate the world of AI.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          {/* Contact Form */}
          <div className="bg-slate-900/50 backdrop-blur-sm rounded-lg border border-slate-800 p-8">
            <h2 className="text-2xl font-bold text-white mb-6">
              Send us a message
            </h2>
            <ContactFormClient />
          </div>

          {/* Contact Info */}
          <div className="space-y-8">
            {/* Email */}
            <div className="bg-slate-900/50 backdrop-blur-sm rounded-lg border border-slate-800 p-6">
              <div className="flex items-start space-x-4">
                <div className="flex-shrink-0">
                  <svg
                    className="w-6 h-6 text-cyan-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white mb-1">
                    Email
                  </h3>
                  <a
                    href="mailto:info@futureagent.net"
                    className="text-slate-400 hover:text-cyan-400 transition-colors"
                  >
                    info@futureagent.net
                  </a>
                </div>
              </div>
            </div>

            {/* Response Time */}
            <div className="bg-slate-900/50 backdrop-blur-sm rounded-lg border border-slate-800 p-6">
              <div className="flex items-start space-x-4">
                <div className="flex-shrink-0">
                  <svg
                    className="w-6 h-6 text-cyan-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white mb-1">
                    Response Time
                  </h3>
                  <p className="text-slate-400">
                    We typically respond within 24-48 hours during business
                    days.
                  </p>
                </div>
              </div>
            </div>


          </div>
        </div>
      </div>
    </div>
  )
}

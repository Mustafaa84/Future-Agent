import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AnalyticsTracker from "@/components/AnalyticsTracker";
import { fetchCategories, fetchPublishedTools } from "@/lib/data-fetching";
import { categoriesWithPublishedTools } from "@/lib/category-visibility";
import GoogleTag from "@/components/GoogleTag";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://futureagent.net"),
  title: "Future Agent - Best AI Tools Directory",
  description: "Discover, compare, and choose the best AI tools for your business",
  verification: {
    google: "k28eQUOs-d5KFpnILWmjddnL4bEb9NdIQi6jV_SGiL4",
  },
  // Site-wide share defaults. A route that sets its own openGraph replaces this
  // object rather than merging with it, so a route that does that uses
  // socialMetadata() from src/lib/seo/social.ts, which carries the same image.
  openGraph: {
    title: "Future Agent - Best AI Tools Directory",
    description: "Discover, compare, and choose the best AI tools for your business",
    siteName: "Future Agent",
    locale: "en_US",
    type: "website",
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "Future Agent - AI tool pricing you can cite" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Future Agent - Best AI Tools Directory",
    description: "Discover, compare, and choose the best AI tools for your business",
    images: ["/og-image.jpg"],
  },
};

// The pillar links in the header and footer come from the same rule the
// directory uses: a category is public only while a published tool is filed
// under it. A link to a category that 404s is worse than no link, so the two
// navigations cannot drift from the directory.
async function navCategories() {
  try {
    const [categories, tools] = await Promise.all([fetchCategories(), fetchPublishedTools()]);
    return categoriesWithPublishedTools(
      (categories || []).filter((c) => c.slug !== "comparisons"),
      tools || []
    ).map((c) => ({ name: c.name, slug: c.slug }));
  } catch {
    return [];
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const categories = await navCategories();
  return (
    <html lang="en">
      <body className={inter.className}>
        <AnalyticsTracker />
        <Header categories={categories} />
        {children}
        <Footer categories={categories} />
        <GoogleTag />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AnalyticsTracker from "@/components/AnalyticsTracker";
import { fetchCategories, fetchPublishedTools } from "@/lib/data-fetching";
import { categoriesWithPublishedTools } from "@/lib/category-visibility";
import { GoogleAnalytics } from "@next/third-parties/google";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Future Agent - Best AI Tools Directory",
  description: "Discover, compare, and choose the best AI tools for your business",
  verification: {
    google: "k28eQUOs-d5KFpnILWmjddnL4bEb9NdIQi6jV_SGiL4",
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
        <GoogleAnalytics gaId="G-29T82L88EK" />
      </body>
    </html>
  );
}

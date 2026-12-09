import { getPublishedToolsForQuiz, getQuizComparisons } from '@/lib/getToolData'
import QuizClient from './QuizClient'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

const quizDescription =
  'Answer four quick questions and get personalized AI tool recommendations based on your goals, budget, and experience level.'

export const metadata = {
  title: 'AI Tool Finder Quiz | Future Agent',
  description: quizDescription,
  alternates: {
    canonical: `${siteUrl}/quiz`,
  },
  openGraph: {
    title: 'AI Tool Finder Quiz | Future Agent',
    description: quizDescription,
    url: `${siteUrl}/quiz`,
    siteName: 'Future Agent',
    images: [
      {
        url: `${siteUrl}/og-image.jpg`,
        width: 1200,
        height: 630,
        alt: 'Future Agent - AI tool finder quiz',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
}

export default async function QuizPage() {
  const [tools, comparisons] = await Promise.all([
    getPublishedToolsForQuiz(),
    getQuizComparisons(),
  ])

  return <QuizClient tools={tools} comparisons={comparisons} />
}

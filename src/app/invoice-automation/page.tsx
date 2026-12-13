import type { Metadata } from 'next'
import Image from 'next/image'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://futureagent.net'

const title = 'Invoice PDFs to Google Sheets, with totals checked | Future Agent'
const description =
  'Get a Google Sheet with your invoice totals checked. Start with a free check on two or three invoices. Paid batches start at $10.'

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: `${siteUrl}/invoice-automation`,
  },
  openGraph: {
    title,
    description,
    url: `${siteUrl}/invoice-automation`,
    siteName: 'Future Agent',
    images: [
      {
        url: `${siteUrl}/invoice-automation/01-pdf-in-row-out.png`,
        width: 1280,
        height: 769,
        alt: 'A PDF invoice on the left and the Google Sheet row it becomes on the right',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
}

const figures = [
  {
    src: '/invoice-automation/01-pdf-in-row-out.png',
    alt: 'A PDF invoice from Northgate Hosting Ltd on the left, and on the right the Google Sheet with two rows written, one for Brightwater Studio Ltd and one for Northgate Hosting Ltd.',
    caption:
      'Two invoices in, two rows out. The PDF on the left becomes the row on the right.',
  },
  {
    src: '/invoice-automation/02-held-for-review.png',
    alt: 'A PDF invoice whose stated total is 868.00 while its subtotal and tax come to 888.00, and beside it a card reading Held for review with both figures shown.',
    caption:
      'A total that does not match is held back, with the figures that did not match written next to it.',
  },
  {
    src: '/invoice-automation/03-duplicate-refused.png',
    alt: 'The same Northgate Hosting invoice shown twice, with the second copy marked Already recorded, refused, and the tracker holding one row for it.',
    caption:
      'A copy of an invoice already recorded is refused, so the sheet keeps one row per invoice.',
  },
]

const cta = 'Email invoices for a free check'
const mailto = `mailto:info@futureagent.net?subject=${encodeURIComponent('Free invoice check')}&body=${encodeURIComponent('Hi, I’d like a free invoice check. I’ve attached two or three sample invoices from my batch. Please let me know whether they’re in scope and which tier fits.')}`

const steps = [
  ['Send the PDFs', 'Start with two or three invoices from your batch.'],
  ['I check the numbers', 'I compare the line items with the subtotal, then check subtotal plus tax minus discount against the total.'],
  ['Get a Google Sheet', 'Invoices that pass go in, one per row. You get a separate list of invoices held back and the figures that disagreed.'],
]

const limits = [
  'Scanned or photographed invoices are not part of either PDF plan.',
  'European number formats',
  'Credit notes',
  'Invoices in languages other than English',
  'Vendors outside software, hosting and services',
  'Batches with more than one currency',
]

const situations = [
  ['Closing the month', 'You need the invoice rows ready before you can reconcile the books.'],
  ['Keeping up with suppliers', 'Bills arrive from twenty different vendors and you want them in one sheet.'],
  ['Doing the books after hours', 'You want to spend less of your evening copying totals out of PDFs.'],
]

const tiers = [
  { name: 'Total check', price: '$10', time: 'Up to 50 invoices · One day', detail: 'For born-digital PDFs. I check every total and list any invoices I held back, with the reason.' },
  { name: 'Total check + hand review', price: '$15', time: 'Up to 50 invoices · One day', detail: 'The same total checks and held-back list. I also read each held invoice myself and tell you what needs fixing.' },
]

const questions = [
  ['What if my invoices are scans?', 'The $10 and $15 options are for PDFs created digitally. Scans and photos are $1 per page on top, and I type in and check each page by hand. Send a sample and I\'ll confirm it\'s readable before you order.'],
  ['What if the invoice total is wrong?', 'I hold the invoice back and show you the total it states and what the numbers add up to. I don’t change the invoice or guess.'],
  ['Will it work with my vendor’s format?', 'Send a sample from that vendor. I’ll tell you if it fits. I take English invoices from software, hosting and service vendors, with one currency per batch.'],
  ['What do I get back?', 'A Google Sheet with one row per accepted invoice: vendor, invoice number, date, currency, line items, subtotal, discount, tax and total. I list any invoices I hold back and why.'],
  ['Can I send a test first?', 'Yes. Attach two or three invoices. I’ll run the same checks on samples that fit and tell you which tier would cover the rest. No charge, no obligation.'],
]

const heading = 'text-2xl font-bold tracking-tight text-white sm:text-4xl'
const body = 'text-base leading-relaxed text-slate-300 sm:text-lg'
const rule = 'border-t border-slate-800 py-12 sm:py-16'

function FreeCheckButton() {
  return (
    <a
      href={mailto}
      className="inline-flex min-h-12 w-fit max-w-full items-center justify-center rounded-lg bg-cyan-400 px-5 py-3 text-center text-base font-bold text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
    >
      {cta}
    </a>
  )
}

export default function InvoiceAutomationPage() {
  return (
    <main className="min-h-screen bg-slate-950">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <section className="py-12 sm:py-20 lg:py-24">
          <h1 className="max-w-4xl text-4xl font-bold leading-[1.09] tracking-tight text-white sm:text-5xl lg:text-6xl">
            Your invoices are in your inbox. Your spreadsheet is still empty.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-200 sm:text-xl">
            Send PDF invoices. Get back a Google Sheet with every total checked. I’ll check your first two or three invoices for free.
          </p>
          <div className="mt-6"><FreeCheckButton /></div>
          <p className="mt-3 text-sm text-slate-400">No obligation. Paid batches start at $10.</p>
        </section>

        <section className={rule} aria-labelledby="manual-work">
          <h2 id="manual-work" className={heading}>Typing it all in takes time</h2>
          <p className={`mt-4 max-w-2xl ${body}`}>
            A month of invoices can take most of a day to type into a spreadsheet. A mistyped total can sit there for months before someone catches it during reconciliation.
          </p>
        </section>

        <section className="mb-12 rounded-2xl border border-cyan-900 bg-slate-900 p-5 sm:mb-16 sm:p-9" aria-labelledby="free-check">
          <h2 id="free-check" className={heading}>See what I find before you pay</h2>
          <p className={`my-4 max-w-2xl ${body}`}>
            Attach two or three of your own invoices. I’ll check whether they fit, run the same checks I use on a paid batch on the ones in scope, and tell you which tier fits the rest. No charge, no obligation.
          </p>
          <p className={`mb-4 max-w-2xl ${body}`}>
            If you&apos;d rather not send your clients&apos; names, blank them out first. The amounts, dates and invoice numbers are all I need.
          </p>
          <FreeCheckButton />
        </section>

        <section className={rule} aria-labelledby="how-it-works">
          <h2 id="how-it-works" className={heading}>How it works</h2>
          <ol className="mt-6 grid gap-3 md:grid-cols-3">
            {steps.map(([title, text], i) => (
              <li key={title} className="rounded-xl border border-slate-800 px-5 py-4">
                <span className="text-sm font-bold text-cyan-300">Step {i + 1}</span>
                <h3 className="my-2 text-lg font-bold text-white">{title}</h3>
                <p className={body}>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={rule} aria-labelledby="what-gets-checked">
          <h2 id="what-gets-checked" className={heading}>If the numbers don’t add up, the row stays out</h2>
          <p className={`mt-4 max-w-2xl ${body}`}>
            Reading the PDF is the easy part. When a total doesn’t match, I show you the stated figure and what the numbers add up to, so you know exactly what to check. I leave the invoice as it is. If the same invoice is already in the sheet, I don’t add it again.
          </p>
          <div className="mt-7 max-w-2xl rounded-xl border border-slate-800 p-5 sm:p-6">
            <h3 className="text-lg font-bold text-white">What I’ll turn down</h3>
            <ul className={`mt-3 list-disc space-y-2 pl-5 ${body}`}>
              {limits.map((limit) => <li key={limit}>{limit}</li>)}
            </ul>
          </div>
        </section>

        <section className={rule} aria-labelledby="samples">
          <h2 id="samples" className={heading}>See what goes in and what stays out</h2>
          <div className="mt-7 grid gap-8 md:grid-cols-3 md:gap-5">
            {figures.map((figure, i) => (
              <figure key={figure.src}>
                <a href={figure.src} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-lg border border-slate-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400">
                  <Image src={figure.src} alt={figure.alt} width={1280} height={769} className="h-auto w-full" sizes="(max-width: 767px) 95vw, 320px" />
                  <span className="sr-only">Open sample {i + 1} full size (opens in a new tab)</span>
                </a>
                <figcaption className="mt-3 text-sm leading-relaxed text-slate-300">
                  {figure.caption}{' '}Sample invoices, generated for this demo.{' '}
                  <a href={figure.src} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-cyan-300 underline underline-offset-2" aria-label={`Open sample ${i + 1} full size (opens in a new tab)`}>Open full size</a>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className={rule} aria-labelledby="who-it-is-for">
          <h2 id="who-it-is-for" className={heading}>Who it’s for</h2>
          <ul className="mt-6 grid gap-5 md:grid-cols-3">
            {situations.map(([title, text]) => (
              <li key={title} className="border-l border-cyan-900 pl-4">
                <h3 className="mb-1 text-lg font-bold text-white">{title}</h3>
                <p className={body}>{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className={rule} aria-labelledby="prices">
          <h2 id="prices" className={heading}>From $10 per 50 invoices</h2>
          <p className={`mt-4 max-w-2xl ${body}`}>If typing a batch into a spreadsheet takes most of a workday, that’s time you can get back. Both options check the math on every invoice and show you what was held back and why.</p>
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
            {tiers.map((tier) => (
              <li key={tier.price} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h3 className="text-base font-bold text-white">{tier.name}</h3>
                  <span className="text-3xl font-bold text-white">{tier.price}</span>
                </div>
                <p className="my-2 font-semibold text-cyan-300">{tier.time}</p>
                <p className={body}>{tier.detail}</p>
              </li>
            ))}
          </ul>
          <p className={`mt-4 ${body}`}>
            <strong className="text-white">Scans and photos:</strong> $1 per page on top of either price, typed in and checked by hand.
          </p>
          <p className="mt-4 text-sm text-slate-400">Prices are in US dollars per 50 invoices. A batch of 250 takes two days: $50 for the total check or $75 with hand review.</p>
          <div className="mt-6"><FreeCheckButton /></div>
        </section>

        <section className={rule} aria-labelledby="questions">
          <h2 id="questions" className={heading}>Before you send a batch</h2>
          <dl className="mt-6 max-w-2xl divide-y divide-slate-800">
            {questions.map(([question, answer]) => (
              <div key={question} className="py-4 first:pt-0">
                <dt className="text-lg font-bold text-white">{question}</dt>
                <dd className={`mt-1 ${body}`}>{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mb-12 rounded-2xl border border-cyan-900 bg-slate-900 p-5 sm:mb-20 sm:p-9" aria-labelledby="start">
          <h2 id="start" className={heading}>Start with two or three invoices</h2>
          <p className={`my-4 max-w-2xl ${body}`}>
            Attach them to an email and I’ll check them, tell you what fits, and suggest a tier for the rest. You don’t have to buy anything.
          </p>
          <FreeCheckButton />
          <p className="mt-3 break-words text-sm text-slate-400">info@futureagent.net</p>
        </section>
      </div>
    </main>
  )
}

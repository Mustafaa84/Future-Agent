// Dated notes shown on a frozen month entry.
//
// A frozen record cannot be corrected in place: the file it is built from is
// hashed on publication and the guard refuses any edit to it. What can be done
// honestly is to say, on the page, what changed after the reading and where the
// current figure lives. Keep notes here, keyed by month, never in the month file.
export type MonthNote = {
  on: string
  body: string
  link: { href: string; label: string }
}

export const MONTH_NOTES: Record<string, MonthNote> = {
  '2026-12': {
    on: '2026-12-31',
    body:
      'n8n Cloud changed how it publishes prices on 31 December 2026: n8n.io/pricing now prints euros billed annually and no month-to-month rate at all. The n8n Cloud rows above are the reading of 28 December, when the same page served dollars and a monthly option, and they are kept exactly as published. Current n8n Cloud pricing, in euros and annual only, is on the',
    link: { href: '/tools/automation-cost-calculator', label: 'automation cost calculator' },
  },
}

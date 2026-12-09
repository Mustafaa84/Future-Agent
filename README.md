This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Tool preview images (do not undo the version segment)

Every tool page emits a social preview image, built in one place by
`src/lib/previewImage.ts` and drawn by `scripts/make-og-images.py`:

    python3 scripts/make-og-images.py tools.json   # one card per published tool
    # tools.json: GET /rest/v1/ai_tools?select=slug,name,category&published=eq.true

The files live in `public/images/tools/<slug>.jpg`. `scripts/check-data.mjs`
fails the build if a published tool has no card there, the same way it fails on
a bad price.

The URL carries a version segment (`?v=2`, `PREVIEW_IMAGE_VERSION`). That is
load-bearing, not decoration. These files are served as static assets with
`cache-control: immutable, max-age=31536000`, so when a URL answered 404 before
the file existed, Cloudflare kept serving that 404 for a year after the file
shipped. Three tool pages were broken exactly that way. When you regenerate or
replace a preview image, bump `PREVIEW_IMAGE_VERSION` so the new file gets a
fresh URL. Removing the query string reintroduces the stale 404.

## Accounts and portals (where the affiliate things actually live)

**Make affiliate dashboard: https://eu1.make.com/user/affiliate**

It is a user-level page, not an organisation page, which is why it was
unfindable: the organisation sidebar lists 44 links and none of them is
affiliate, Make's help article describes the dashboard without linking it, and
the March 2026 welcome email contains no link to it either. Reach it by clicking
your avatar (top right) and then "Affiliate program" in that menu, next to
Organizations, Email preferences, Time zone options, API access, 2FA and
Settings.

Stable and safe to reuse: no query string, no session token in the URL, and it
is zone-specific (EU accounts are on eu1). Signed out it answers 404, so it only
renders for an authenticated user.

Payout conditions, both required, not either: at least 100 dollars in commission,
and that commission must come from at least three distinct referred
organisations. The dashboard shows them as two counters, "Minimum payout" and
"Minimum organizations", out of 100 and 3. Make's help article only states the
money rule; the three-organisation rule is visible in the dashboard and in
Make's public API reference for GET /api/v2/affiliate/commission-info, which
returns minimumPayout, minimumOrganizations and availablePayoutDistinctOrgs.

Affiliate link format: any Make URL with ?pc=<code> appended (Make's own welcome
email), e.g. www.make.com/en/register?pc=roayaonline.

**Zapier affiliate:** PartnerStack portal at https://dash.partnerstack.com,
account info@futureagent.net, referral link https://try.zapier.com/1c5vmpes22dp
(one hundred dollars per referral, paid after the customer stays 35 days,
monthly).

**CustomGPT.ai affiliate:** link is https://customgpt.ai/?fpr=roaya81, approved
March 2026, 15 to 20 percent for two years.

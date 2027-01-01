# data/

Two kinds of file live here, and the difference decides what may be done to them.

## Inputs

Something reads these: the site, a guard, or the build. A change can change a
page or fail a build, so they are edited deliberately and their checks are strict.

| file | read by |
| --- | --- |
| `article-facts.json` | `scripts/check-article-facts.mjs` |
| `source-ledger.json` | `scripts/check-source-ledger.mjs`, `scripts/sync-known-sources.mjs` |
| `vendor-facts.json` | `scripts/check-vendor-facts.mjs`, tool pages |
| `tool-offers.json` | tool pages |
| `model-claims.json` | `scripts/check-model-claims.mjs` |
| `review-figures.json` | tool pages |
| `table-sample.json` | `scripts/check-tables.mjs` |
| `title-price-baseline.json` | `scripts/check-title-prices.mjs` |
| `mobile-copy-baseline.json` | `scripts/check-mobile-table-copies.mjs` |
| `browser-only-sources.json` | `scripts/check-source-ledger.mjs` |
| `price-index/` | `src/lib/price-index.ts` (the hub and month routes), `scripts/check-price-index.mjs` |

A baseline file in this list may only shrink. Raising a number in one turns a
guard into an allowlist.

## Records

Nothing reads these. They are kept because losing them loses work, and they are
committed for the same reason a lab notebook is kept: so the next person does not
start from memory.

| file | what it is |
| --- | --- |
| `backlink-opportunities.json` | the backlink agent's registry of directories and link opportunities, with a status per entry |

A record is never a build input, and no guard asserts what its contents mean:
`scripts/check-backlink-registry.mjs` checks only that the file still parses, that
the list is not empty, and that every entry has a status and an https URL. If a
check started asserting what a status means, the registry would stop being worked
the moment someone invented a better status.

## When a page is rewritten, the record is re-derived

`article-facts.json` and `source-ledger.json` quote the page's own sentences. That
is what makes them checkable: the guard compares each claim's text to the stored
body, and a claim whose sentence is gone means the prose moved and nobody re-read
the source.

So a rewrite is not an edit to the record, it is a re-derivation. On 30 December
`chatgpt-vs-claude-comparison` was rewritten from a plans comparison into a
twenty-prompt run. Fourteen of its claims described sentences that no longer
existed, and the guard named six of them before anyone looked at the rest. The fix
is not to patch the survivors: read the new page, retire every claim whose
sentence is gone, and record the new ones with their own sources and read dates.

The same night `make-vs-n8n-same-automation` was published with no record at all.
A page is not finished when it is saved in the admin. It is finished when its
record exists and `scripts/check-article-facts.mjs` exits 0.

The record is keyed by slug, and the guard compares it against rendered
sentences. So a page that is rewritten but keeps its slug looks unchanged to
everything except this check: the slug still resolves, the record still loads, the
page still renders, and the deploy still goes green. That is exactly how the
comparison page shipped on 30 December with fourteen claims describing prose that
no longer existed. When a rewrite is planned, the record is part of the work.

## A missing block is better than an invented one

Three tool pages (`/tools/kit`, `/tools/pabbly-connect`, `/tools/murf`) quote
prices and carry no review-record block, because their vendor pricing pages do not
yield a text capture the ledger checker can verify. That is the correct state to
leave them in.

Do not "fix" it by writing entries marked verified that nothing verified, and do
not invent a source to silence a warning. A page with no block is a gap a reader
cannot see; a page with a block nobody checked is a false claim on the page that
promises checking. If a capture is impossible, say so and leave the page alone.

The same rule covers a warning that stays red: two derived figures in
`n8n-vs-zapier` are printed as past their re-read date because they carry no
source URL. They are our arithmetic on two read prices, so there is nothing to
re-read, and the warning is meant to stay until someone gives it a better shape.

## A price drawn into a chart is outside the guard

`scripts/check-article-facts.mjs` reads text. A figure rendered inside an image is
invisible to it, so a chart can carry a price nobody can check and no guard will
say so. Found on 31 December 2026 when `/blog/n8n-hosting-cost`'s hosting chart was
redrawn: the old PNG drew "n8n Cloud Starter $24" as a bar, the page had already
been corrected to the euro figure, and the only reason the mismatch surfaced was a
person looking at the picture.

The rule until an image check exists: every chart that carries a price spells that
price out in its caption, in text the guard can read. `n8n-hosting-cost`'s first
figure now has "Starter €20 for 2,500 executions, Pro €50 for 10,000, Business
€667 for 40,000" in its caption for exactly this reason, and the claim in
`article-facts.json` quotes the caption rather than the picture.

This is a documented hole, not a solved one. Do not trust a green build to mean
the numbers in the charts are right, and do not build a half-check that reads
images: people would trust it.

## A price computed in a component is outside the guard too

Found 31 December 2026 with `/tools/automation-cost-calculator`. Its rates live in
a data module (`rates.ts`) and the price index, and the numbers reach the page
through a client component rather than prose, so `scripts/check-article-facts.mjs`
sees nothing: it matches claims to stored sentences, and there are none to match.

What does exist is weaker than a check and worth saying plainly. Every rate in the
calculator carries its source URL and the date it was read beside the number, and
the page prints both under each result, so a reader can go and look. Three ledger
entries (`calc:n8n:*`) hold the n8n rates and verify against n8n.io/pricing. But
nothing compares the component's output to the file it reads, so a rate edited in
`rates.ts` without its ledger entry would still render.

Same rule as the charts: a documented hole, not a solved one. Do not trust a green
build to mean a computed price is right, and do not build a half-check for it.

## Downloads are listed, not discovered

`data/downloads.json` lists every file a reader can download, with its expected
content type and an assertion saying what "the file is really there" means for
that file: an n8n workflow must parse and carry a non-empty `nodes` array, a PDF
must start with `%PDF` and clear a minimum size. `scripts/check-live.mjs` reads
the list and checks status, type and assertion.

Why a list: a file behind an email gate is invisible to the sitemap walk (the
page is listed, the file is not) and to the link crawl (the links do not exist
until someone signs up). A build that dropped `public/sample`, renamed a file or
served the PDF as octet-stream would leave the success state handing out dead
links while every other check stayed green. Add an entry when you publish a
download; an entry naming an assertion the check does not implement fails
loudly, so nothing can be listed and quietly not checked.

## /free/* is outside every guard

Found 1 January 2027 with `/free/n8n-daily-watch`. Pages under `/free/` are not
blog posts and not tool pages: `scripts/check-article-facts.mjs` reads
`blog_posts`, the source ledger reads vendor pages, and neither looks here. The
figures on that page are our own run log - 502, 121, 195 and 459 ms, the `Extra
data: line 1 column 49` append error, n8n 1.123.113 - so there is no vendor page
to compare them to and no record that would fail if they were edited.

What exists instead: those figures sit in one object,
`src/app/free/n8n-daily-watch/session.ts`, with the run log and its date beside
them, and the page renders from it. That is a habit, not a check - nothing
verifies the object against a log, and nothing stops someone editing it.

To guard it properly the run log would have to be committed somewhere the guard
can read, the way `data/article-facts.json` holds the blog's claims: a record
keyed by page, with each figure, the log it came from and the date. Until that
exists, treat any number under `/free/` as unverified, and do not add more pages
there that carry measurements.

## Adding a file

If the site or a guard will read it, it belongs in Inputs with a check. If it is
a record, it belongs in Records with, at most, a shape check. A new file that is
neither should not be in this directory: put it where it is used, or leave it out
of the repo.

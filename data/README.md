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

## Adding a file

If the site or a guard will read it, it belongs in Inputs with a check. If it is
a record, it belongs in Records with, at most, a shape check. A new file that is
neither should not be in this directory: put it where it is used, or leave it out
of the repo.

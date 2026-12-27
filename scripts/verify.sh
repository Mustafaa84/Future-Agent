#!/usr/bin/env bash
# Post-deploy verification: the checks that need the database, then the checks
# that need the live site.
#
# Why this exists: the build is a function of the commit alone (npm run
# build:ci), so anything that depends on a published row or on the deployed
# site has to be asked after the deploy. This is that ask, in one command with
# one verdict.
#
# Exit codes carry the meaning, the same way guards.sh does:
#   0  everything answered
#   1  a claim, a page or a guard is red: publish-side, someone has to fix it
#   2  something could not be read or run: tooling-side, nothing was checked
#
# Usage: npm run verify [-- --base https://futureagent.net]
# Env: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the guards.
set -u
cd "$(dirname "$0")/.." || exit 1

REPORT=.verify-report.txt
commit=$(git rev-parse --short HEAD 2>/dev/null || echo 'no-git')
{
  echo "verify  $(date -u +%Y-%m-%dT%H:%M:%SZ)  commit ${commit}"
  echo
  echo "== guards: database and repo =="
} > "$REPORT"

bash scripts/guards.sh 2>&1 | tee -a "$REPORT"
guards=${PIPESTATUS[0]}

{
  echo
  echo "== live: the deployed site =="
} >> "$REPORT"
node scripts/check-live.mjs "$@" 2>&1 | tee -a "$REPORT"
live=${PIPESTATUS[0]}

{
  echo
  echo "== layout: does anything break out of its box at phone width =="
} >> "$REPORT"
# The promo card that spilled 49px past its own border on every phone passed
# the build, the guards and the live check: it was only wrong at a width nobody
# looked at. This looks at 390 and 768 and fails on a child outside its parent.
node scripts/check-overflow.mjs "$@" 2>&1 | tee -a "$REPORT"
layout=${PIPESTATUS[0]}

{
  echo
  echo "== tables: can a reader read the columns at phone width =="
} >> "$REPORT"
# check-overflow cannot see this one: a table wider than the article is clipped by
# the article, so the document never grows and nothing is "outside its parent". On
# 26 Dec /blog/n8n-hosting-cost shipped a four-column pricing table at 390 where
# every row was hundreds of pixels tall and the last column was cut off, and the
# layout check was green. This measures the table itself: treatment, right edge, row height.
#
# It samples rather than sweeping: the full sitemap pass is ~70 pages and two
# minutes, which is the sort of cost that gets a check switched off the first time
# someone is in a hurry. It checks the pages this commit touched; when the commit
# touches a shared renderer or stylesheet instead, every table on the site could
# have moved, so it checks the standing sample in data/table-sample.json. Either
# way it prints which pages it sampled, so a skip is visible rather than assumed.
# The full pass runs in the scheduled sweep: node scripts/check-tables.mjs
table_sample=""
table_shared=0
for f in $(git diff --name-only "${commit}~1" "${commit}" 2>/dev/null); do
  case "$f" in
    src/app/page.tsx) table_sample="$table_sample,/" ;;
    src/app/*/page.tsx)
      route=$(printf '%s' "$f" | sed -e 's#^src/app##' -e 's#/page\.tsx$##')
      case "$route" in
        *'['*) table_shared=1 ;;
        *) table_sample="$table_sample,$route" ;;
      esac
      ;;
    src/app/globals.css|src/app/*.css|src/app/layout.tsx|src/components/*|src/lib/*|src/middleware.ts|tailwind.config.*)
      table_shared=1
      ;;
  esac
done
table_sample=$(printf '%s' "$table_sample" | sed 's/^,//')
if [ "$table_shared" -eq 1 ] || [ -z "$table_sample" ]; then
  table_sample=$(node -e "console.log(require('./data/table-sample.json').pages.join(','))")
  table_reason="a shared renderer or stylesheet changed (or no page of its own), so the standing table sample"
else
  table_reason="the pages this commit touched"
fi
echo "tables: sampling ${table_sample}  [${table_reason}; the full pass is the scheduled sweep]" | tee -a "$REPORT"
node scripts/check-tables.mjs "$@" --only "$table_sample" 2>&1 | tee -a "$REPORT"
tables=${PIPESTATUS[0]}

{
  echo
  echo "== figures: does a figure fit the box that holds it =="
} >> "$REPORT"
# check-overflow compares a child with its parent, so a figure wider than the box
# that holds it passes as long as the box itself sits inside the article. That is
# how three 680px figure blocks lived on tool pages at 390 with their headlines cut.
# This measures scrollWidth against clientWidth inside the container, on every tool
# page at both widths, and fails if any figure is wider than the box a reader sees.
node scripts/check-inner-overflow.mjs "$@" --prefix /tools --widths 390,768 2>&1 | tee -a "$REPORT"
figures=${PIPESTATUS[0]}

verdict=0
[ "$guards" -ne 0 ] && verdict=$guards
[ "$live" -ne 0 ] && [ "$verdict" -eq 0 ] && verdict=$live
[ "$layout" -ne 0 ] && [ "$verdict" -eq 0 ] && verdict=$layout
[ "$tables" -ne 0 ] && [ "$verdict" -eq 0 ] && verdict=$tables
[ "$figures" -ne 0 ] && [ "$verdict" -eq 0 ] && verdict=$figures

{
  echo
  case "$verdict" in
    0) echo "verify: PASS  guards exit ${guards}, live exit ${live}, layout exit ${layout}, tables exit ${tables}, figures exit ${figures}" ;;
    1) echo "verify: RED   guards exit ${guards}, live exit ${live}, layout exit ${layout}, tables exit ${tables}, figures exit ${figures}  publish-side: fix the claim, page, layout or guard named above" ;;
    *) echo "verify: NOT CHECKED  guards exit ${guards}, live exit ${live}, layout exit ${layout}, tables exit ${tables}, figures exit ${figures}  tooling-side: a page could not be read or was not rendered, so nothing was compared there, see above" ;;
  esac
} | tee -a "$REPORT"

exit "$verdict"

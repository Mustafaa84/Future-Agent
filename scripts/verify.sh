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
node scripts/check-tables.mjs "$@" 2>&1 | tee -a "$REPORT"
tables=${PIPESTATUS[0]}

verdict=0
[ "$guards" -ne 0 ] && verdict=$guards
[ "$live" -ne 0 ] && [ "$verdict" -eq 0 ] && verdict=$live
[ "$layout" -ne 0 ] && [ "$verdict" -eq 0 ] && verdict=$layout
[ "$tables" -ne 0 ] && [ "$verdict" -eq 0 ] && verdict=$tables

{
  echo
  case "$verdict" in
    0) echo "verify: PASS  guards exit ${guards}, live exit ${live}, layout exit ${layout}, tables exit ${tables}" ;;
    1) echo "verify: RED   guards exit ${guards}, live exit ${live}, layout exit ${layout}, tables exit ${tables}  publish-side: fix the claim, page, layout or guard named above" ;;
    *) echo "verify: NOT CHECKED  guards exit ${guards}, live exit ${live}, layout exit ${layout}, tables exit ${tables}  tooling-side: a page could not be read or was not rendered, so nothing was compared there, see above" ;;
  esac
} | tee -a "$REPORT"

exit "$verdict"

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

verdict=0
[ "$guards" -ne 0 ] && verdict=$guards
[ "$live" -ne 0 ] && [ "$verdict" -eq 0 ] && verdict=$live
[ "$layout" -ne 0 ] && [ "$verdict" -eq 0 ] && verdict=$layout

{
  echo
  case "$verdict" in
    0) echo "verify: PASS  guards exit ${guards}, live exit ${live}, layout exit ${layout}" ;;
    1) echo "verify: RED   guards exit ${guards}, live exit ${live}, layout exit ${layout}  publish-side: fix the claim, page, layout or guard named above" ;;
    *) echo "verify: NOT CHECKED  guards exit ${guards}, live exit ${live}, layout exit ${layout}  tooling-side: a page could not be read or was not rendered, so nothing was compared there, see above" ;;
  esac
} | tee -a "$REPORT"

exit "$verdict"

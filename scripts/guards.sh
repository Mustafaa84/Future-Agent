#!/usr/bin/env bash
# Run every guard and judge each one by its EXIT CODE, not by what it printed.
#
# Why this exists: check-source-ledger prints its summary and its UNREADABLE
# lines but exits 2 when an entry cannot be read. Reading the output and piping
# it through tail loses that, and a guard can sit red for a week while every
# sweep looks clean. Run this, look at PASS/FAIL, and treat any FAIL as a
# failure in the report.
#
# Env needed: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and
# NODE_OPTIONS="--require /tmp/dnsshim.js" for the database guards.
#
# check-source-ledger ignores its page cache once a page is 12 hours old, so a
# first run after a quiet spell renders about forty vendor pages and can take
# several minutes. If the call times out, run it again: it resumes from the
# pages it already rendered. Sites that answer a headless browser with 403
# (make.com, perplexity.ai) come back as "could not be read" and exit 2; read
# those pages in the cloud browser and seed them with
# scripts/seed-page-cache.sh <url> <text-file>.
set -u
cd "$(dirname "$0")/.." || exit 1

fail=0
passed=0

run() {
  local name=$1
  shift
  local out code
  out=$("$@" 2>&1)
  code=$?
  if [ "$code" -eq 0 ]; then
    passed=$((passed + 1))
    printf 'PASS  %-22s exit 0\n' "$name"
  else
    fail=$((fail + 1))
    printf 'FAIL  %-22s exit %s\n' "$name" "$code"
    printf '%s\n' "$out" | tail -20 | sed 's/^/        /'
  fi
}

run check-routes       node scripts/check-routes.mjs --allow-skip
run check-data         node scripts/check-data.mjs --allow-skip
run check-tool-tables  node scripts/check-tool-tables.mjs --allow-skip
run check-article-facts node scripts/check-article-facts.mjs --allow-skip
run check-vendor-facts node scripts/check-vendor-facts.mjs --allow-skip
run check-figures      node scripts/check-figures.mjs --allow-skip
run check-comparisons  node scripts/check-comparisons.mjs --allow-skip
run check-source-ledger node scripts/check-source-ledger.mjs
run check-blog-cats    node scripts/check-blog-cats.js
run check-alternatives node scripts/check-alternatives.mjs --allow-skip

echo
if [ "$fail" -eq 0 ]; then
  echo "guards: ${passed} passed, 0 failed"
  exit 0
fi
echo "guards: ${passed} passed, ${fail} FAILED"
exit 1

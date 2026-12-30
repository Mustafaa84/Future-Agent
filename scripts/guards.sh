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
# NODE_OPTIONS="--require /tmp/dnsshim.js" for the database guards. The runner
# refuses to start without the two credentials rather than let a skip pass.
#
# The database half of this suite is owned by the accuracy agent, not by the
# nightly audit. Two runners on one suite is how two verdicts that disagree get
# born, so the audit reports "database half: owned by the accuracy agent" and
# never runs these itself. It follows that the hash below matters: a verdict is
# only ever about the tree it ran on.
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

# Six of these guards skip themselves when the database credentials are absent,
# and with --allow-skip a skip exits 0 - a clean-looking pass that checked
# nothing. In a build that is honest, because Vercel has no database; here the
# verdict is the point, so stop before running anything and say so.
if [ -z "${NEXT_PUBLIC_SUPABASE_URL:-}" ] || [ -z "${SUPABASE_SERVICE_ROLE_KEY:-}" ]; then
  echo "guards: NOT READ - NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set."
  echo "  Most guards would skip and report PASS, so no verdict was taken. Nothing was checked."
  exit 2
fi

# The hash is part of the verdict. A guard run on a tree that is not origin/main
# is a statement about that tree, and a run that never says which tree it was on
# cannot be told apart from a current one - which is exactly how a nightly audit
# reported clean results for a week on a checkout thirty-two commits behind.
tree_head=$(git rev-parse --short HEAD 2>/dev/null || echo unknown)
tree_origin=$(git rev-parse --short origin/main 2>/dev/null || echo unknown)
if [ "$tree_origin" = "unknown" ]; then
  tree_line="tree: HEAD ${tree_head}, origin/main not fetched - this verdict is about HEAD only"
elif [ "$tree_head" = "$tree_origin" ]; then
  tree_line="tree: HEAD ${tree_head}, origin/main ${tree_origin}"
else
  tree_line="tree: HEAD ${tree_head} but origin/main is ${tree_origin} - THIS VERDICT IS ABOUT A STALE TREE"
fi
echo "$tree_line"

fail=0
passed=0
drift=0
unread=0
unrendered=0

# Exit codes carry the meaning, so keep them apart: a claim that no longer
# matches its page is a publishing problem, a page that could not be read is a
# tooling problem, and a log that shows one word for both sends the wrong person.
run() {
  local name=$1
  shift
  local out code
  out=$("$@" 2>&1)
  code=$?
  case "$code" in
    0)
      passed=$((passed + 1))
      printf 'PASS       %-22s exit 0\n' "$name"
      ;;
    1)
      drift=$((drift + 1))
      printf 'DRIFT      %-22s exit 1  a claim no longer matches its page\n' "$name"
      printf '%s\n' "$out" | tail -25 | sed 's/^/           /'
      ;;
    2)
      unread=$((unread + 1))
      printf 'NOT READ   %-22s exit 2  nothing was checked, needs a browser read\n' "$name"
      printf '%s\n' "$out" | grep -E "NOT READ|needs a cloud-browser read|HTTP 4|blocked|timed out" | head -25 | sed 's/^/           /'
      ;;
    4)
      # The source page itself is gone. Not tooling: no re-read will bring it
      # back, so the claim needs a new source or the sentence needs to change.
      drift=$((drift + 1))
      printf 'GONE       %-22s exit 4  a cited source page no longer exists\n' "$name"
      printf '%s\n' "$out" | grep -E "GONE|SOURCE GONE|no longer exists" | head -25 | sed 's/^/           /'
      ;;
    3)
      # The page loaded, but its text never carried the claim: the plan cards had
      # not rendered. Tooling-side like exit 2, and deliberately a different word,
      # so nobody reads it as a vendor changing a number.
      unrendered=$((unrendered + 1))
      printf 'NOT RENDERED %-19s exit 3  the page loaded but its text never carried the claim\n' "$name"
      printf '%s\n' "$out" | grep -E "NOT RENDERED|never arrived|seed-page-cache|exit 3" | head -25 | sed 's/^/           /'
      ;;
    *)
      fail=$((fail + 1))
      printf 'FAIL       %-22s exit %s\n' "$name" "$code"
      printf '%s\n' "$out" | tail -25 | sed 's/^/           /'
      ;;
  esac
}

run check-routes       node scripts/check-routes.mjs --allow-skip
run check-content-secrets node scripts/check-content-secrets.mjs
run check-data         node scripts/check-data.mjs --allow-skip
run check-tool-tables  node scripts/check-tool-tables.mjs --allow-skip
run check-article-facts node scripts/check-article-facts.mjs --allow-skip
# A post or tool the admin form will not submit cannot be corrected at all, and
# the browser fails silently: no request, no message, a button that does nothing.
run check-form-fields node scripts/check-form-fields.mjs --allow-skip
# The page's own "Last updated" sentence is prose; the header, dateModified and
# sitemap all come from updated_at. A sentence that lags the row tells a reader
# the page is older than the date we give search engines.
run check-last-updated node scripts/check-last-updated.mjs --allow-skip
run check-mobile-table-copies node scripts/check-mobile-table-copies.mjs --allow-skip
run check-price-index   node scripts/check-price-index.mjs
run check-backlink-registry node scripts/check-backlink-registry.mjs
# A price in a title or a description is the first thing a reader and a crawler see,
# and the ledger used to cover body copy only: /tools/se-ranking's title carried $129
# with nothing re-reading it. This fails when a price appears in a title or
# description that no ledger entry names, with the existing twenty-four fields on a
# written-down baseline so a new one cannot hide behind them.
run check-title-prices node scripts/check-title-prices.mjs --allow-skip
run check-vendor-facts node scripts/check-vendor-facts.mjs --allow-skip
run check-figures      node scripts/check-figures.mjs --allow-skip
run check-comparisons  node scripts/check-comparisons.mjs --allow-skip
run check-source-ledger node scripts/check-source-ledger.mjs
run check-blog-cats    node scripts/check-blog-cats.js
run check-alternatives node scripts/check-alternatives.mjs --allow-skip
# A model name and a plan claim are facts with a source and a date. The ledger
# in data/model-claims.json holds both; a page that names a model nobody
# verified, or sells a plan a number the vendor does not, fails here.
run check-model-claims node scripts/check-model-claims.mjs
# Review text is plain text that the page turns into links for two shapes only.
# The external branch has no live instance yet, so its fixtures are the proof.
run check-linkify      node --experimental-strip-types scripts/test-linkify.mjs
# The save-path refusal for a raw HTML tag in review text. The page escapes what
# it renders, so a pasted anchor becomes visible debris with a live URL inside it,
# and the writer has to hear it at save time. A build guard cannot do this job:
# the text lives in the database, which a build does not have.
run check-review-markup node scripts/test-content-guard.mjs
# The block on a page claims what we checked, and a wrong count there is worse
# than no block: it is a number that looks like rigour. The fixtures fix what
# each field means, and the last cases run the same functions over the real files
# so a page cannot print a total the data does not support.
run check-review-record node scripts/test-review-record.mjs
# The retry decision inside check-source-ledger: whether a page that came back
# short is still painting or simply short. It is a predicate, so it is tested with
# fixtures rather than by waiting for the next slow vendor.
run check-readiness    node scripts/test-page-readiness.mjs
# The ledger's source.method is two things at once: a note for a person and an
# instruction for the checker. A note appended after the steps ("billing=\"monthly\";
# US price list") made six entries unreadable on 28 December, and an empty
# "browser:" clause used to mean "no interaction" - a typo that looked verified.
# The vocabulary is what goes wrong, so it is tested with fixtures.
run check-ledger-steps node scripts/check-source-ledger.mjs --self-test
run check-price-index-steps node scripts/check-price-index.mjs --self-test
run check-backlink-steps node scripts/check-backlink-registry.mjs --self-test

# A category's text and its list describe the same thing, or they do not. This
# warns, never fails: a clumsy sentence is not a reason to block a publish, but
# a voice tool under Writing is a reason to look.
cat_out=$(node scripts/check-categories.mjs 2>&1)
cat_code=$?
if [ "$cat_code" -eq 0 ]; then
  first=$(printf '%s\n' "$cat_out" | head -1)
  case "$first" in
    OK*) printf 'PASS       %-22s %s\n' "check-categories" "${first#OK  }" ;;
    *)   printf 'WARN       %-22s %s\n' "check-categories" "$first"
         printf '%s\n' "$cat_out" | grep '^WARN      ' | sed 's/^WARN      /           /' | head -20 ;;
  esac
elif [ "$cat_code" -eq 2 ]; then
  unread=$((unread + 1))
  printf 'NOT READ   %-22s exit 2  %s\n' "check-categories" "$(printf '%s\n' "$cat_out" | head -1)"
fi

# A published page whose /go/ link earns nothing looks exactly like one that
# does. This never changes the exit code: a tool can be worth publishing before
# its program exists. It is printed every run so it cannot be forgotten.
aff_out=$(node scripts/check-affiliate-links.mjs 2>&1)
aff_code=$?
if [ "$aff_code" -eq 0 ]; then
  printf 'WARN       %-22s %s\n' "check-affiliate-links" "$(printf '%s\n' "$aff_out" | head -1)"
  printf '%s\n' "$aff_out" | grep '^WARN' | sed 's/^WARN      /           /' | head -20
elif [ "$aff_code" -eq 2 ]; then
  unread=$((unread + 1))
  printf 'NOT READ   %-22s exit 2  %s\n' "check-affiliate-links" "$(printf '%s\n' "$aff_out" | head -1)"
fi

echo
summary="guards: ${passed} passed, ${drift} drifted, ${unread} not read, ${unrendered} not rendered, ${fail} failed  [${tree_line}]"
echo "$summary"
if [ "$drift" -gt 0 ] || [ "$fail" -gt 0 ]; then
  echo "  drifted or failed: a claim no longer matches its page, or a guard broke. Publish-side."
  exit 1
fi
if [ "$unrendered" -gt 0 ]; then
  echo "  not rendered: a page loaded without the text the claim needs, so nothing was compared there."
  echo "  Tooling-side, not a drift: re-read each named URL in the cloud browser and seed it with"
  echo "  scripts/seed-page-cache.sh. If the page really has changed, the next run says DRIFT."
  exit 2
fi
if [ "$unread" -gt 0 ]; then
  echo "  not read: pages could not be read, so nothing was checked there. Tooling-side:"
  echo "  read each named URL in the cloud browser and seed it with scripts/seed-page-cache.sh."
  exit 2
fi
exit 0

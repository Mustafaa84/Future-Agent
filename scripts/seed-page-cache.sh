#!/usr/bin/env bash
# Seed check-source-ledger's page cache from text read in the cloud browser.
#
# Why: make.com and perplexity.ai answer a headless browser with 403, so the
# guard reports those claims as "could not be read" even though the page is
# public and a real browser reads it fine. Reading it in the cloud browser and
# seeding the cache lets the guard verify the tokens against today's text
# instead of giving up.
#
# Usage: scripts/seed-page-cache.sh <url> <text-file> [interaction]
# The text file must be the page's visible text (cloud_browser read-page
# --format text), not HTML. The cache lives in .page-cache/ inside the repo
# (gitignored): /tmp does not survive a sandbox restart, and a verdict that
# depends on a wiped capture turns red for a reason unrelated to the site.
set -eu
url=${1:?url}
text=${2:?text file}
[ -s "$text" ] || { echo "empty text file: $text" >&2; exit 1; }
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${SL_CACHE_DIR:-$root/.page-cache}
mkdir -p "$dir"
# Optional third argument: the interaction the entry names, in the same
# vocabulary the checker parses (billing="monthly", slider=2000, ...). The cache
# key includes it, because a page read at one billing period is not the same
# capture as the page as it first renders.
spec=${3:-}
key=""
if [ -n "$spec" ]; then
  key=$(node -e '
    const spec = process.argv[1]
    const steps = spec.split(";").map((x) => x.trim()).filter(Boolean).map((part) => {
      let m
      if ((m = part.match(/^tab\s*=\s*"([^"]+)"/i))) return { kind: "tab", arg: m[1] }
      if ((m = part.match(/^billing\s*=\s*"(yearly|monthly)"/i))) return { kind: "billing", arg: m[1].toLowerCase() }
      if ((m = part.match(/^slider\s*=\s*(\d+)/i))) return { kind: "slider", arg: Number(m[1]) }
      if ((m = part.match(/^select\s*=\s*"([^"]+)"\s*=\s*"([^"]+)"/i))) return { kind: "select", arg: [m[1], m[2]] }
      throw new Error("unknown interaction step: " + part)
    })
    console.log("|chain:" + JSON.stringify(steps))
  ' "$spec")
fi
hash=$(printf '%s' "$url$key" | sha1sum | cut -d' ' -f1)
cp "$text" "$dir/$hash.txt"
printf '%s\t%s\t%s\n' "$(date -Iseconds)" "$url" "$hash" >> "$dir/PROVENANCE.log"
echo "$dir/$hash.txt"

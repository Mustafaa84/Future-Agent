#!/usr/bin/env bash
# Seed check-source-ledger's page cache from text read in the cloud browser.
#
# Why: make.com and perplexity.ai answer a headless browser with 403, so the
# guard reports those claims as "could not be read" even though the page is
# public and a real browser reads it fine. Reading it in the cloud browser and
# seeding the cache lets the guard verify the tokens against today's text
# instead of giving up.
#
# Usage: scripts/seed-page-cache.sh <url> <text-file>
# The text file must be the page's visible text (cloud_browser read-page
# --format text), not HTML.
set -eu
url=${1:?url}
text=${2:?text file}
[ -s "$text" ] || { echo "empty text file: $text" >&2; exit 1; }
dir=${SL_CACHE_DIR:-/tmp/sl-page-cache}
mkdir -p "$dir"
hash=$(printf '%s' "$url" | sha1sum | cut -d' ' -f1)
cp "$text" "$dir/$hash.txt"
printf '%s\t%s\t%s\n' "$(date -Iseconds)" "$url" "$hash" >> "$dir/PROVENANCE.log"
echo "$dir/$hash.txt"

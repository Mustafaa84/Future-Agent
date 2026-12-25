// Blog posts whose URL answers a permanent redirect.
//
// The record stays in the database - the redirect needs it to keep working, and
// unpublishing is a separate decision - but nothing may list it: a <loc> in the
// sitemap or a link on /blog that lands on a 301 tells a crawler and a reader
// two different things about the same address. next.config.ts owns the
// redirects; scripts/check-live.mjs fails when a redirect source appears in the
// sitemap, so this list cannot quietly fall behind it.
export const REDIRECTED_POST_SLUGS = new Set(['muse-by-meta-review'])

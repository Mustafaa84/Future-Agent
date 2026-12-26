// Where a post card sends the reader, when that is not the post itself.
//
// A post can outlive the reason it was written. /blog/muse-by-meta-review now
// redirects to /tools/muse-ai, and the cards that promote it are generated from
// the post's own slug, so every one of them took a redirect hop and showed a
// post title for a page that is a tool page now. The redirect is right - old
// links keep working - but a card we generate today should not depend on it.
//
// The trade, so the next person knows which way to move it: this is a map in the
// code because five entries are reviewable in a diff and cannot drift from the
// component that reads them. If it grows past a screenful, that is the moment to
// put it in the database as a field on the post, because a map nobody can scan
// is a map nobody maintains.
export const CARD_TARGETS: Record<string, string> = {
  'muse-by-meta-review': '/tools/muse-ai',
}

/** The href a card for this post should use. Falls back to the post's own URL. */
export function cardHref(post: { slug: string }): string {
  return CARD_TARGETS[post.slug] ?? `/blog/${post.slug}`
}

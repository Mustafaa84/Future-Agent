// One place builds the social preview URL for a tool page, so the page's
// og:image, its twitter card and its structured data cannot drift apart.
//
// The files are static assets served with a one-year immutable cache. A URL
// that was requested before the file existed got cached as a 404 for that full
// year, so the version segment is the only way to publish a corrected image
// under a fresh URL.
export const PREVIEW_IMAGE_VERSION = 2

export function previewImagePath(slug: string): string {
  return `/images/tools/${slug}.jpg?v=${PREVIEW_IMAGE_VERSION}`
}

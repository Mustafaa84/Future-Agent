// How our own visits say they are ours.
//
// Two markers, because the two clients differ. A Playwright check can set a
// request header; the cloud browser cannot set headers on a navigation, but we
// choose the URL it opens, so it appends ?internal=1. The header is invisible to
// the browser, so middleware copies either marker into a first-party cookie: the
// rest of that session then stays tagged without carrying the query string.
//
// The cookie is the thing GA4 can act on. Our sandboxes and the cloud browser do
// not hold stable addresses, so an IP rule in GA4 would either miss us or catch
// real readers; a traffic_type on the hit is the only marker that travels with
// the visit.
export const INTERNAL_COOKIE = 'fa_internal'
export const INTERNAL_HEADER = 'x-futureagent-internal'

/** Does this request say it is ours? Header first, then the query marker. */
export function requestIsInternal(headers: Headers, search: URLSearchParams): boolean {
  if (headers.get(INTERNAL_HEADER) === '1') return true
  return search.get('internal') === '1'
}

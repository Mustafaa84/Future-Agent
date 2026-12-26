// Is this page still painting?
//
// A skeleton and a finished page are the same URL and the same status. manus.im
// serves three placeholder cards and fills them about ten seconds later; the
// checker read it at 1.2s, retried at 2.5s, saw skeletons both times, and eleven
// rows sat at NOT RENDERED for weeks. A person reading the same page at six
// seconds reached the same wrong conclusion.
//
// The signal is not a fixed wait, because most pages are ready in one and a
// blanket eight seconds across 584 entries is a different tool. It is what came
// back:
//   - text far shorter than the last capture we hold for that entry, which is
//     what a page looks like before its data arrives and after it has;
//   - a short body that says it is loading;
//   - nothing at all.
// A short but complete page must NOT trigger a re-read: a 300-word page is
// finished, not half-built, and it is the reason the loading-word test is
// separate from the length test.
export const LOADING_WORDS = /loading|preparing|please wait|skeleton|just a moment/i
export const SHORT_BODY = 400
export const SHORTER_THAN_LAST_CAPTURE = 0.6

export function looksUnfinished(text, previousText = '') {
  const t = (text || '').replace(/\s+/g, ' ').trim()
  if (!t) return true
  const p = (previousText || '').replace(/\s+/g, ' ').trim()
  if (p.length > 600 && t.length < p.length * SHORTER_THAN_LAST_CAPTURE) return true
  if (t.length < SHORT_BODY && LOADING_WORDS.test(t)) return true
  return false
}

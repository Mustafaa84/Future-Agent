import Script from 'next/script'

// GA4, loaded by hand so one hit can be marked before it is sent.
//
// Next's GoogleAnalytics component emits the standard snippet and gives us no
// place to say "this visit is ours". The order below is the whole point:
// gtag('js') first, then the traffic_type on our own visits, then config - which
// is what sends the first page_view. A set() after config would leave that first
// page_view untagged, and the first page_view is the one that matters most,
// because most of our checks open one page and leave.
//
// The internal test reads the cookie the middleware writes (and the query marker,
// for the very first load before any cookie exists). A reader's browser has
// neither, so a reader's hit is byte-for-byte what it was before.
const GA_ID = 'G-29T82L88EK'

const INIT = `
window.dataLayer = window.dataLayer || [];
function gtag(){ dataLayer.push(arguments); }
gtag('js', new Date());
try {
  var marked = document.cookie.split('; ').indexOf('fa_internal=1') !== -1
    || new URLSearchParams(window.location.search).get('internal') === '1';
  if (marked) { gtag('set', { traffic_type: 'internal' }); }
} catch (e) {}
gtag('config', '${GA_ID}');
`

export default function GoogleTag() {
  return (
    <>
      <Script
        id="gtag-init"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{ __html: INIT }}
      />
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
        strategy="afterInteractive"
      />
    </>
  )
}

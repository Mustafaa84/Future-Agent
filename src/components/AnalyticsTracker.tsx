'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

export default function AnalyticsTracker() {
    const pathname = usePathname();

    useEffect(() => {
        // Basic debounce to avoid double counting in dev or rapid nav
        const timer = setTimeout(() => {
            // ?internal=1 marks this page view as ours. The cloud browser cannot
            // set a header on a navigation, but the URL is ours to choose, so the
            // marker travels in the query string and the route drops the write.
            // Either marker: the query string on a first marked load, or the
            // cookie the middleware wrote, which is how the rest of a marked
            // session keeps its page views out of the table.
            const internal =
                new URLSearchParams(window.location.search).get('internal') === '1' ||
                document.cookie.split('; ').indexOf('fa_internal=1') !== -1
            fetch('/api/analytics', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    path: pathname,
                    referrer: document.referrer,
                    internal,
                }),
            }).catch((err) => console.error('Failed to send analytics:', err));
        }, 1000);

        return () => clearTimeout(timer);
    }, [pathname]);

    return null;
}

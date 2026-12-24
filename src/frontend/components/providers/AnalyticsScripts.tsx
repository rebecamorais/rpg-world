'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

import { usePathname } from 'next/navigation';
import Script from 'next/script';

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';
import { toast } from 'sonner';

import {
  applyOwnerMark,
  hasSessionCookie,
  isDeleteAccountPath,
  isOwnerBrowser,
  isPublicPath,
  isSafeReferrer,
  redactAnalyticsUrl,
} from '@frontend/lib/analytics';

// Cloudflare Web Analytics (cookieless visit counts). The token is public: it only identifies the
// site.
const CLOUDFLARE_BEACON_TOKEN = '356fc3bfc2dd43c4b8f065945a42eb32';

// The script stays loaded after client-side navigation, so what must not be sent is dropped here
function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  if (isOwnerBrowser() || isDeleteAccountPath(new URL(event.url).pathname)) return null;
  return { ...event, url: redactAnalyticsUrl(event.url) };
}

type Load = { measure: boolean; cloudflare: boolean };

// The address may carry a new mark, so it is applied before the mark is read. Applying it twice
// gives the same result.
function markChanged(): boolean {
  return applyOwnerMark(window.location.search);
}

function decideLoad(firstPathname: string): Load {
  markChanged();
  return {
    measure: !isOwnerBrowser(),
    cloudflare:
      isPublicPath(firstPathname) && !hasSessionCookie() && isSafeReferrer(document.referrer),
  };
}

const subscribeNever = () => () => {};
const onClient = () => true;
const onServer = () => false;

/**
 * Cloudflare and Vercel analytics, both off in a browser marked by the owner and on the account
 * deletion page, whose address carries a token.
 *
 * The Cloudflare beacon has no hook to edit what it sends, and once loaded it follows every
 * navigation (even with `spa: false`, its performance report takes the current address). So it
 * loads only for a signed-out visitor who arrives on a public page: from there the app is reached
 * through a full page load, and no sheet or table address can reach it. Nor may it come as the
 * referrer.
 *
 * A client component, so the root layout stays static. `enabled` is production only (decided on
 * the server: VERCEL_ENV isn't available in the browser).
 */
export function AnalyticsScripts({ enabled }: { enabled: boolean }) {
  const pathname = usePathname() ?? '/';
  const [firstPathname] = useState(pathname);
  // False on the server and on hydration: only the browser knows the mark and the session
  const inBrowser = useSyncExternalStore(subscribeNever, onClient, onServer);
  // Decided once, on the first render in the browser, from the page of the first load
  const [load, setLoad] = useState<Load | null>(null);
  if (inBrowser && !load) setLoad(decideLoad(firstPathname));

  useEffect(() => {
    // Also outside production, so the mark can be tried anywhere
    if (markChanged()) toast(`analytics: ${isOwnerBrowser() ? 'off' : 'on'}`);
  }, []);

  if (!enabled || !load?.measure || isDeleteAccountPath(pathname)) return null;

  return (
    <>
      {load.cloudflare && (
        <Script
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon={JSON.stringify({ token: CLOUDFLARE_BEACON_TOKEN })}
          strategy="afterInteractive"
        />
      )}
      <Analytics beforeSend={beforeSend} />
    </>
  );
}

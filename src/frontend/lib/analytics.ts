import { withoutLocale } from '@/i18n/routing';

// What the two analytics tools get to see. The owner's own visits are left out by a mark in the
// browser, turned on and off by opening any page with ?analytics=off or ?analytics=on.

const OWNER_MARK_KEY = 'rpgworld:no-analytics';
const OWNER_MARK_PARAM = 'analytics';

/** True when the address asked to change the mark. A blocked storage changes nothing. */
export function applyOwnerMark(search: string): boolean {
  const value = new URLSearchParams(search).get(OWNER_MARK_PARAM);
  if (value !== 'off' && value !== 'on') return false;
  try {
    if (value === 'off') localStorage.setItem(OWNER_MARK_KEY, '1');
    else localStorage.removeItem(OWNER_MARK_KEY);
  } catch {
    // Storage blocked: the caller reports the mark as it really is
  }
  return true;
}

export function isOwnerBrowser(): boolean {
  try {
    return localStorage.getItem(OWNER_MARK_KEY) !== null;
  } catch {
    return false;
  }
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const INVITE_CODE = /(\/parties\/join\/)[^/]+/;

/**
 * The address without sheet and table IDs and invite codes. Query and hash go too (?next=, ?party=
 * and tokens carry the same things), except the utm_ parameters.
 */
export function redactAnalyticsUrl(href: string): string {
  const url = new URL(href);
  url.pathname = url.pathname.replace(INVITE_CODE, '$1[code]').replace(UUID, '[id]');
  const campaign = [...url.searchParams].filter(([name]) => name.startsWith('utm_'));
  const query = new URLSearchParams(campaign).toString();
  // Built by hand: `URL` would percent-encode the brackets of the placeholders
  const path = url.pathname.replace(/%5B/g, '[').replace(/%5D/g, ']');
  return `${url.origin}${path}${query && `?${query}`}`;
}

export function isDeleteAccountPath(pathname: string): boolean {
  return pathname.replace(/\/$/, '').endsWith('/delete-account');
}

const PUBLIC_PATHS = new Set([
  '/',
  '/features',
  '/support',
  '/privacy',
  '/terms',
  '/login',
  '/register',
  '/forgot-password',
]);

/** Pages a signed-out visitor can only leave for the app through a full page load. */
export function isPublicPath(pathname: string): boolean {
  const path = withoutLocale(pathname).replace(/(.)\/$/, '$1');
  return PUBLIC_PATHS.has(path) || path === '/demo' || path.startsWith('/demo/');
}

/**
 * A full page load from a sheet or table (signing out, say) hands its address over as the
 * referrer, which the Cloudflare beacon sends. Only our own public pages and other sites pass.
 */
export function isSafeReferrer(referrer: string): boolean {
  if (!referrer) return true;
  const url = new URL(referrer);
  return url.origin !== window.location.origin || isPublicPath(url.pathname);
}

/** A Supabase session cookie, as the root layout's inline script reads it. */
export function hasSessionCookie(): boolean {
  return /(?:^|;\s*)sb-/.test(document.cookie);
}

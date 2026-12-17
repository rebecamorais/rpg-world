import { globalConfigAdapter } from '@flags-sdk/global-config';
import { flag } from 'flags/next';

/**
 * Maintenance mode: while it is on, every page shows the maintenance screen with a 503 (see
 * proxy.ts). Switched in the `flags` item of the project's Vercel Global Config (formerly Edge
 * Config) as `{ "maintenance": true }`, with no deploy, so it keeps working while the database is
 * down.
 *
 * Off when it can't be read (no store in dev, CI and tests; the item or key missing; the store
 * unreachable): a flag that fails must never take the site down. Connecting the store creates
 * GLOBAL_CONFIG (EDGE_CONFIG on stores connected before the rename, which the adapter also reads).
 * The store is only read when one of them exists, since the adapter throws without it.
 */
const hasStore = Boolean(process.env.GLOBAL_CONFIG || process.env.EDGE_CONFIG);

/**
 * How long an instance reuses what it read, so how long a switch can take to reach everyone. Every
 * read counts against the plan's monthly quota, and one page load runs the proxy some 20 times: the
 * router prefetches each link on the page. The value is the same for every visitor.
 */
const READ_TTL_MS = 60_000;
let lastRead: { value: Promise<unknown>; expiresAt: number } | undefined;

/** Requests that arrive together share one read; a failed one isn't kept, so the next tries again. */
function readMaintenance(): Promise<unknown> {
  if (lastRead && Date.now() < lastRead.expiresAt) return lastRead.value;
  const read = { value: readStore(), expiresAt: Date.now() + READ_TTL_MS };
  lastRead = read;
  read.value.catch(() => {
    if (lastRead === read) lastRead = undefined;
  });
  return read.value;
}

async function readStore(): Promise<unknown> {
  // The adapter only uses the headers as a per-request cache key; a fresh object reads the store
  return globalConfigAdapter<boolean, never>().decide({
    key: 'maintenance',
    headers: new Headers() as never,
    cookies: {} as never,
  });
}

export const maintenanceFlag = flag<boolean>({
  key: 'maintenance',
  description: 'Shows the maintenance screen on every page',
  defaultValue: false,
  // The flag hands back whatever the store holds; the proxy only takes a real `true`
  decide: () => (hasStore ? (readMaintenance() as Promise<boolean>) : false),
});

/**
 * For the health route (app/api/health): reads the same store as the flag, but throws where the
 * flag falls back to off without a word (store unreachable, item or key missing, a value that isn't
 * a boolean). A good answer is reused for up to READ_TTL_MS: the route is public, and each read
 * counts against the quota. The flag itself keeps its silent fallback. Passes when no store is
 * connected (dev, CI, tests), where there is nothing to check, but not in production: there a
 * missing store means maintenance can't be turned on.
 */
export async function checkMaintenanceStore(): Promise<void> {
  if (!hasStore) {
    if (process.env.VERCEL_ENV === 'production') throw new Error('No flag store connected');
    return;
  }
  const value = await readMaintenance();
  if (typeof value !== 'boolean') {
    throw new Error(`Flag "${maintenanceFlag.key}" is not a boolean`);
  }
}

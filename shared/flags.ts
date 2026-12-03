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
 * The adapter is only built when one of them exists, since it throws without it.
 */
const hasStore = Boolean(process.env.GLOBAL_CONFIG || process.env.EDGE_CONFIG);

export const maintenanceFlag = flag<boolean>({
  key: 'maintenance',
  description: 'Shows the maintenance screen on every page',
  defaultValue: false,
  ...(hasStore ? { adapter: globalConfigAdapter } : { decide: () => false }),
});

/**
 * For the health route (app/api/health): reads the same store as the flag, but throws where the
 * flag falls back to off without a word (store unreachable, item or key missing, a value that isn't
 * a boolean). The flag itself keeps its silent fallback. Passes when no store is connected (dev,
 * CI, tests), where there is nothing to check, but not in production: there a missing store means
 * maintenance can't be turned on.
 */
export async function checkMaintenanceStore(): Promise<void> {
  if (!hasStore) {
    if (process.env.VERCEL_ENV === 'production') throw new Error('No flag store connected');
    return;
  }
  // The adapter only uses the headers as a per-request cache key; a fresh object reads the store
  const value: unknown = await globalConfigAdapter<boolean, never>().decide({
    key: maintenanceFlag.key,
    headers: new Headers() as never,
    cookies: {} as never,
  });
  if (typeof value !== 'boolean') {
    throw new Error(`Flag "${maintenanceFlag.key}" is not a boolean`);
  }
}

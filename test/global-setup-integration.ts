import { createClient } from '@supabase/supabase-js';

import { setupTestEnvironment } from './setup-env';
import { acquireTestDbLock } from './test-db-lock';

// orphan_avatar_objects answers through PostgREST, which stops at max_rows (1000 in db-test)
const PAGE = 1000;

/**
 * Every test starts with the tables truncated, so the images earlier runs uploaded are all orphans.
 * Nothing removed them, and past 1000 the list that orphan_avatar_objects returns (oldest first) no
 * longer reaches the files a test has just uploaded. Starting each run with the bucket empty keeps
 * those tests about their own files.
 */
async function removeLeftoverAvatars() {
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
  );

  const truncate = await admin.schema('test_helpers').rpc('truncate_all_tables');
  if (truncate.error) throw new Error(`Failed to truncate tables: ${truncate.error.message}`);

  for (;;) {
    const { data, error } = await admin.rpc('orphan_avatar_objects', { min_age: '0 seconds' });
    if (error) throw new Error(`Failed to list leftover avatars: ${error.message}`);
    const names = (data ?? []) as string[];
    if (names.length === 0) return;

    const removed = await admin.storage.from('avatars').remove(names);
    if (removed.error)
      throw new Error(`Failed to remove leftover avatars: ${removed.error.message}`);
    if (names.length < PAGE) return;
  }
}

// Runs once before the workers start, so the keys it puts in process.env reach every test.
// Kept out of the config file so that loading the config (e.g. by knip) has no side effects.
// The returned function is the teardown: it frees the test database for the next run.
export default async function setup() {
  setupTestEnvironment();
  const release = acquireTestDbLock(process.env.NEXT_PUBLIC_SUPABASE_URL!, 'integration');
  await removeLeftoverAvatars();
  return release;
}

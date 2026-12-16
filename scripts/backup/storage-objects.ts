/**
 * Copies the Storage images, which no database dump includes.
 *
 *   npx tsx scripts/backup/storage-objects.ts backup  <folder of the dump>
 *   npx tsx scripts/backup/storage-objects.ts restore <folder of the dump>
 *
 * Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment and never prints them.
 * `backup` only reads. `restore` writes to the project in SUPABASE_URL, after the database restore.
 */
import { createClient } from '@supabase/supabase-js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  type BlobStore,
  type BucketApi,
  type StoredObject,
  backupBucket,
  restoreBucket,
} from './storage-backup';

const [command, folder] = process.argv.slice(2);
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

function stop(message: string): never {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

if ((command !== 'backup' && command !== 'restore') || !folder) {
  stop('usage: storage-objects.ts backup|restore <folder of the dump>');
}
if (!url || !key) stop('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be in the environment');

const client = createClient(url, key, { auth: { persistSession: false } });
const blobs = join(folder, 'storage');
const manifestPath = join(folder, 'storage-manifest.json');

const store: BlobStore = {
  write: (name, bytes) => writeFile(join(blobs, name), bytes, { mode: 0o600 }),
  read: (name) => readFile(join(blobs, name)),
};

function bucketApi(bucket: string): BucketApi {
  const files = client.storage.from(bucket);
  return {
    async list(prefix, page) {
      const { data, error } = await files.list(prefix, {
        ...page,
        sortBy: { column: 'name', order: 'asc' },
      });
      if (error) throw error;
      return data;
    },
    async download(path) {
      const { data, error } = await files.download(path);
      if (error) throw error;
      return new Uint8Array(await data.arrayBuffer());
    },
    async upload(path, body, options) {
      // upsert: data.sql already brought the storage.objects row, without the file behind it.
      const { error } = await files.upload(path, body, { ...options, upsert: true });
      if (error) throw error;
    },
  };
}

function report(done: string, failures: { path: string; reason: string }[]) {
  console.log(done);
  for (const { path, reason } of failures) console.error(`  failed: ${path}: ${reason}`);
  if (failures.length > 0) process.exitCode = 1;
}

if (command === 'backup') {
  await mkdir(blobs, { recursive: true, mode: 0o700 });
  const { data: buckets, error } = await client.storage.listBuckets();
  if (error) stop(error.message);

  const objects: StoredObject[] = [];
  const failures: { path: string; reason: string }[] = [];
  for (const { id } of buckets) {
    const result = await backupBucket(id, bucketApi(id), store);
    objects.push(...result.objects);
    failures.push(...result.failures);
  }
  await writeFile(manifestPath, `${JSON.stringify(objects, null, 2)}\n`, { mode: 0o600 });
  report(`Saved ${objects.length} files from ${buckets.length} buckets.`, failures);
} else {
  const objects = JSON.parse(await readFile(manifestPath, 'utf8')) as StoredObject[];
  let restored = 0;
  const failures: { path: string; reason: string }[] = [];
  for (const bucket of new Set(objects.map((object) => object.bucket))) {
    const ofBucket = objects.filter((object) => object.bucket === bucket);
    const result = await restoreBucket(ofBucket, bucketApi(bucket), store);
    restored += result.restored;
    failures.push(...result.failures);
  }
  report(`Restored ${restored} of ${objects.length} files.`, failures);
}

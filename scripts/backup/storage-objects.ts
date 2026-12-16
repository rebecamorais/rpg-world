/**
 * Copies the Storage images, which no database dump includes.
 *
 *   npx tsx scripts/backup/storage-objects.ts backup  <folder of the dump>
 *   npx tsx scripts/backup/storage-objects.ts restore <folder of the dump> <address of the new project>
 *
 * Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment and never prints them.
 * `backup` only reads. `restore` writes to the project in SUPABASE_URL, after the database restore, and
 * refuses one that already serves files.
 */
import { createClient } from '@supabase/supabase-js';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  type BlobStore,
  type BucketApi,
  type Failure,
  type StoredObject,
  backupBucket,
  firstServedFile,
  missingFromCopy,
  restoreBucket,
} from './storage-backup';

const [command, folder, target] = process.argv.slice(2);
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

function stop(message: string): never {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

if ((command !== 'backup' && command !== 'restore') || !folder) {
  stop(
    'usage: storage-objects.ts backup <folder of the dump> | restore <folder of the dump> <address of the new project>',
  );
}
if (!url || !key) stop('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be in the environment');
const { host } = new URL(url);
// Said twice on purpose: a production URL left in the environment must not be written over
if (command === 'restore' && target !== host) {
  stop(
    `SUPABASE_URL is ${host}, and the address given is ${target ?? 'missing'}: nothing was sent`,
  );
}

// Only dump.sh makes this folder, and never inside a repository
await access(join(folder, 'SHA256SUMS')).catch(() =>
  stop(`${folder} is not a folder made by dump.sh: run it first`),
);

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

function report(done: string, failures: Failure[]) {
  console.log(done);
  for (const { path, reason } of failures) console.error(`  failed: ${path}: ${reason}`);
  if (failures.length > 0) process.exitCode = 1;
}

async function bucketIds() {
  const { data, error } = await client.storage.listBuckets();
  if (error) stop(error.message);
  return data.map(({ id }) => id);
}

const objects: StoredObject[] = [];
const failures: Failure[] = [];

if (command === 'backup') {
  // The files are named by hash: the manifest is the only thing that says which image each one is
  const exists = await access(manifestPath).then(
    () => true,
    () => false,
  );
  if (exists) {
    stop(`${manifestPath} already exists: make a new dump, or move it away if it was incomplete`);
  }
  const buckets = await bucketIds();
  // A key that may not read them gets an empty list, not an error
  if (buckets.length === 0) {
    stop('this project lists no buckets: is SUPABASE_SERVICE_ROLE_KEY really the service role?');
  }
  await mkdir(blobs, { recursive: true, mode: 0o700 });
  for (const bucket of buckets) {
    const result = await backupBucket(bucket, bucketApi(bucket), store);
    objects.push(...result.objects);
    failures.push(...result.failures);
  }
  await writeFile(manifestPath, `${JSON.stringify(objects, null, 2)}\n`, { mode: 0o600 });
  report(`Saved ${objects.length} files from ${buckets.length} buckets.`, failures);
} else {
  objects.push(...(JSON.parse(await readFile(manifestPath, 'utf8')) as StoredObject[]));
  const buckets = await bucketIds();
  console.log(`Restoring into ${host}`);
  for (const bucket of buckets) {
    const served = await firstServedFile(bucketApi(bucket)).catch((error: Error) =>
      stop(`couldn't tell whether ${host} is in use (${error.message}): nothing was sent`),
    );
    if (served) {
      stop(
        `${host} already serves ${bucket}/${served}: restore only into a new project. ` +
          'If this is the new one and an earlier restore stopped halfway, see the guide.',
      );
    }
  }
  let restored = 0;
  for (const bucket of new Set([...buckets, ...objects.map((object) => object.bucket)])) {
    const ofBucket = objects.filter((object) => object.bucket === bucket);
    const result = await restoreBucket(ofBucket, bucketApi(bucket), store);
    restored += result.restored;
    failures.push(...result.failures);
    if (buckets.includes(bucket)) {
      failures.push(...(await missingFromCopy(ofBucket, bucketApi(bucket))));
    }
  }
  report(`Restored ${restored} of ${objects.length} files.`, failures);
}

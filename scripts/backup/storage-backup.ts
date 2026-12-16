import { createHash } from 'node:crypto';

/** What the backup needs from one Storage bucket. The CLI wraps supabase-js; the tests use a fake. */
export interface BucketApi {
  list(
    prefix: string,
    page: { limit: number; offset: number },
  ): Promise<{ name: string; id: string | null; metadata: Record<string, unknown> | null }[]>;
  download(path: string): Promise<Uint8Array>;
  upload(
    path: string,
    body: Uint8Array,
    options: { contentType: string; cacheControl: string },
  ): Promise<void>;
}

export interface BlobStore {
  write(name: string, bytes: Uint8Array): Promise<void>;
  read(name: string): Promise<Uint8Array>;
}

export interface StoredObject {
  bucket: string;
  path: string;
  contentType: string;
  cacheControl: string;
  size: number;
  sha256: string;
}

interface Failure {
  path: string;
  reason: string;
}

const PAGE = 1000;
const DEFAULT_CACHE_SECONDS = '3600';

const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function* walk(
  api: BucketApi,
  prefix = '',
): AsyncGenerator<{ path: string; metadata: Record<string, unknown> }> {
  for (let offset = 0; ;) {
    const page = await api.list(prefix, { limit: PAGE, offset });
    // Stop on an empty page, not on a short one: the server may cap a page below what was asked.
    if (page.length === 0) return;
    offset += page.length;
    for (const entry of page) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      // Storage lists a folder as an entry without an id.
      if (entry.id === null) yield* walk(api, path);
      else yield { path, metadata: entry.metadata ?? {} };
    }
  }
}

export async function backupBucket(bucket: string, api: BucketApi, store: BlobStore) {
  const objects: StoredObject[] = [];
  const failures: Failure[] = [];

  for await (const { path, metadata } of walk(api)) {
    try {
      const bytes = await api.download(path);
      const sha256 = hash(bytes);
      // Named by hash: part of an object's path is chosen by whoever uploaded it.
      await store.write(sha256, bytes);
      objects.push({
        bucket,
        path,
        contentType: String(metadata.mimetype ?? 'application/octet-stream'),
        cacheControl:
          /max-age=(\d+)/.exec(String(metadata.cacheControl ?? ''))?.[1] ?? DEFAULT_CACHE_SECONDS,
        size: bytes.byteLength,
        sha256,
      });
    } catch (error) {
      failures.push({ path, reason: reasonOf(error) });
    }
  }
  return { objects, failures };
}

export async function restoreBucket(objects: StoredObject[], api: BucketApi, store: BlobStore) {
  let restored = 0;
  const failures: Failure[] = [];

  for (const { path, sha256, contentType, cacheControl } of objects) {
    try {
      const bytes = await store.read(sha256);
      if (hash(bytes) !== sha256) throw new Error('the local copy does not match its hash');
      await api.upload(path, bytes, { contentType, cacheControl });
      if (hash(await api.download(path)) !== sha256) {
        throw new Error('the uploaded file came back different');
      }
      restored += 1;
    } catch (error) {
      failures.push({ path, reason: reasonOf(error) });
    }
  }
  return { restored, failures };
}

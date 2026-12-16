import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  type BlobStore,
  type BucketApi,
  type StoredObject,
  backupBucket,
  firstServedFile,
  isMissing,
  missingFromCopy,
  restoreBucket,
} from './storage-backup';

const sha = (text: string) => createHash('sha256').update(text).digest('hex');

function fakeBucket(files: Record<string, string>, { pageSize = 1000 } = {}) {
  const content = new Map(Object.entries(files));
  const uploads: { path: string; contentType: string; cacheControl: string }[] = [];
  const api: BucketApi = {
    async list(prefix, { limit, offset }) {
      const names = new Map<string, boolean>();
      for (const path of content.keys()) {
        if (prefix && !path.startsWith(`${prefix}/`)) continue;
        const rest = prefix ? path.slice(prefix.length + 1) : path;
        names.set(rest.split('/')[0], rest.includes('/'));
      }
      const page = [...names].sort().slice(offset, offset + Math.min(limit, pageSize));
      return page.map(([name, isFolder]) => ({
        name,
        id: isFolder ? null : `id-${name}`,
        metadata: isFolder ? null : { mimetype: 'image/png', cacheControl: 'max-age=60' },
      }));
    },
    async download(path) {
      const text = content.get(path);
      if (text === undefined) throw new Error('not found');
      return new TextEncoder().encode(text);
    },
    async upload(path, body, options) {
      content.set(path, new TextDecoder().decode(body));
      uploads.push({ path, ...options });
    },
  };
  return { api, content, uploads };
}

function memoryStore() {
  const blobs = new Map<string, Uint8Array>();
  const store: BlobStore = {
    write: async (name, bytes) => void blobs.set(name, bytes),
    read: async (name) => {
      const bytes = blobs.get(name);
      if (!bytes) throw new Error('missing');
      return bytes;
    },
  };
  return { blobs, store };
}

describe('backupBucket', () => {
  it('walks every folder and records how to upload each file again', async () => {
    const { api } = fakeBucket({ 'user-1/avatar': 'a', 'user-1/sheets/x/full': 'b' });
    const { store } = memoryStore();

    const { objects, failures } = await backupBucket('avatars', api, store);

    expect(failures).toEqual([]);
    expect(objects).toEqual([
      {
        bucket: 'avatars',
        path: 'user-1/avatar',
        contentType: 'image/png',
        cacheControl: '60',
        size: 1,
        sha256: sha('a'),
      },
      {
        bucket: 'avatars',
        path: 'user-1/sheets/x/full',
        contentType: 'image/png',
        cacheControl: '60',
        size: 1,
        sha256: sha('b'),
      },
    ]);
  });

  it('keeps reading until the last page, even when the server caps the page size', async () => {
    const files = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`u${i}/avatar`, `${i}`]));
    const { api } = fakeBucket(files, { pageSize: 3 });

    const { objects } = await backupBucket('avatars', api, memoryStore().store);

    expect(objects).toHaveLength(7);
  });

  it('names the files on disk by hash, so an object path never becomes a path on this computer', async () => {
    const { api } = fakeBucket({ 'user-1/../../../.bashrc': 'evil' });
    const { blobs, store } = memoryStore();

    await backupBucket('avatars', api, store);

    expect([...blobs.keys()]).toEqual([sha('evil')]);
  });

  it('reports a file it could not download and saves the others', async () => {
    const { api } = fakeBucket({ 'user-1/avatar': 'a', 'user-2/avatar': 'b' });
    const download = api.download;
    api.download = async (path) => {
      if (path === 'user-1/avatar') throw new Error('gone');
      return download(path);
    };

    const { objects, failures } = await backupBucket('avatars', api, memoryStore().store);

    expect(objects.map(({ path }) => path)).toEqual(['user-2/avatar']);
    expect(failures).toEqual([{ path: 'user-1/avatar', reason: 'gone' }]);
  });
});

describe('restoreBucket', () => {
  async function backedUp() {
    const { blobs, store } = memoryStore();
    const { objects } = await backupBucket(
      'avatars',
      fakeBucket({ 'user-1/avatar': 'a', 'user-2/avatar': 'b' }).api,
      store,
    );
    return { blobs, store, objects };
  }

  it('uploads each file with its type and cache time, and reads it back', async () => {
    const { store, objects } = await backedUp();
    const target = fakeBucket({});

    const { restored, failures } = await restoreBucket(objects, target.api, store);

    expect({ restored, failures }).toEqual({ restored: 2, failures: [] });
    expect(Object.fromEntries(target.content)).toEqual({
      'user-1/avatar': 'a',
      'user-2/avatar': 'b',
    });
    expect(target.uploads[0]).toEqual({
      path: 'user-1/avatar',
      contentType: 'image/png',
      cacheControl: '60',
    });
  });

  it('never uploads a local file that does not match its hash', async () => {
    const { blobs, store, objects } = await backedUp();
    blobs.set(objects[0].sha256, new TextEncoder().encode('corrupted'));
    const target = fakeBucket({});

    const { restored, failures } = await restoreBucket(objects, target.api, store);

    expect(restored).toBe(1);
    expect(failures).toEqual([
      { path: 'user-1/avatar', reason: 'the local copy does not match its hash' },
    ]);
    expect(target.content.has('user-1/avatar')).toBe(false);
  });

  it('reports a file that came back different from the server', async () => {
    const { store, objects } = await backedUp();
    const target = fakeBucket({});
    target.api.download = async () => new TextEncoder().encode('other');

    const { restored, failures } = await restoreBucket(
      objects as StoredObject[],
      target.api,
      store,
    );

    expect(restored).toBe(0);
    expect(failures).toHaveLength(2);
  });
});

describe('firstServedFile', () => {
  it('finds a file the target already serves, so a live project is never overwritten', async () => {
    expect(await firstServedFile(fakeBucket({ 'user-1/avatar': 'live' }).api)).toBe(
      'user-1/avatar',
    );
  });

  it('lets a freshly restored project through: rows in the list, no files behind them', async () => {
    const { api } = fakeBucket({ 'user-1/avatar': 'x', 'user-2/avatar': 'y' });
    api.download = async () => {
      throw Object.assign(new Error('Internal Server Error'), { status: 500, statusCode: '500' });
    };

    expect(await firstServedFile(api)).toBeNull();
    expect(await firstServedFile(fakeBucket({}).api)).toBeNull();
  });

  it('a download that fails for another reason stops the check: the project may be live', async () => {
    const { api } = fakeBucket({ 'user-1/avatar': 'live' });
    api.download = async () => {
      throw Object.assign(new Error('Service unavailable'), { status: 503 });
    };

    await expect(firstServedFile(api)).rejects.toThrow('Service unavailable');
  });

  it.each([
    [{ status: 404 }, true],
    [{ status: 400, statusCode: '404' }, true],
    // A row with no file behind it
    [{ status: 500, statusCode: '500' }, true],
    [{ status: 429 }, false],
    [{ status: 503, statusCode: '503' }, false],
    [new TypeError('fetch failed'), false],
    [undefined, false],
  ])('%o means the file is missing: %s', (error, missing) => {
    expect(isMissing(error)).toBe(missing);
  });
});

describe('missingFromCopy', () => {
  it('names what the database lists and the copy does not have', async () => {
    const { store } = memoryStore();
    const { objects } = await backupBucket(
      'avatars',
      fakeBucket({ 'user-1/avatar': 'a' }).api,
      store,
    );
    const target = fakeBucket({ 'user-1/avatar': 'a', 'user-2/avatar': 'b' });

    expect(await missingFromCopy(objects, target.api)).toEqual([
      { path: 'user-2/avatar', reason: 'the database lists it, but this copy does not have it' },
    ]);
  });
});

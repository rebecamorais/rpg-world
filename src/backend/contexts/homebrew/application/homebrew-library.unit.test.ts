import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { HomebrewErrorCodes } from '../domain/HomebrewError';
import type { HomebrewEntry, HomebrewEntryRepo } from '../domain/homebrew-entry.repo';
import { HomebrewLibrary } from './homebrew-library';

const ITEM_ID = '00000000-0000-4000-8000-000000000001';
const SPELL_ID = '00000000-0000-4000-8000-000000000002';

const entry = (over: Partial<HomebrewEntry>): HomebrewEntry => ({
  id: ITEM_ID,
  ownerId: 'me',
  system: 'dnd_5e',
  type: 'item',
  name: 'x',
  data: {},
  schemaVersion: 1,
  createdAt: '',
  updatedAt: '2026-12-13T12:00:00+00:00',
  archivedAt: null,
  ...over,
});

/**
 * A repo that returns whatever has the id, wider than today's RLS (as party sharing would be,
 * HOMEBREW-D1), so the library's own guards are what is tested. Every write finds nothing.
 */
const repo = (rows: HomebrewEntry[]): HomebrewEntryRepo => ({
  listOwn: async () => rows,
  findByIds: async (ids) => rows.filter((row) => ids.includes(row.id)),
  findOnCharacter: async (_characterId, ids) => rows.filter((row) => ids.includes(row.id)),
  create: async () => rows[0],
  update: async () => null,
  archive: async () => null,
});

const library = (rows: HomebrewEntry[]) =>
  new HomebrewLibrary(repo(rows), {
    system: 'dnd_5e',
    type: 'item',
    input: z.object({ name: z.string() }),
    parseKey: (key) => /^dnd5e:homebrew:item:(.+)$/.exec(key)?.[1] ?? null,
    toDto: (e) => ({ id: e.id, type: e.type }),
  });

describe('HomebrewLibrary', () => {
  it('an item key that names a spell entry finds nothing', async () => {
    const spell = entry({ id: SPELL_ID, type: 'spell' });
    const key = `dnd5e:homebrew:item:${SPELL_ID}`;
    expect(await library([spell]).findByKeys([key])).toEqual([]);
    expect(await library([spell]).findOnCharacter('hero', [key])).toEqual([]);
  });

  it('an entry of another game system is not found by key, nor on a sheet', async () => {
    const key = `dnd5e:homebrew:item:${ITEM_ID}`;
    const other = library([entry({ system: 'other' })]);
    expect(await other.findByKeys([key])).toEqual([]);
    expect(await other.findOnCharacter('hero', [key])).toEqual([]);
    expect(await library([entry({})]).findByKeys([key])).toEqual([{ id: ITEM_ID, type: 'item' }]);
  });

  it('a stale edit of your own entry answers stale', async () => {
    const edit = library([entry({})]).update('me', ITEM_ID, {
      name: 'y',
      updatedAt: '2026-12-13T11:00:00+00:00',
    });
    await expect(edit).rejects.toMatchObject({ code: HomebrewErrorCodes.STALE });
  });

  it("a stale edit of someone else's entry answers not found, never stale", async () => {
    const edit = library([entry({ ownerId: 'someone-else' })]).update('me', ITEM_ID, {
      name: 'y',
      updatedAt: '2026-12-13T11:00:00+00:00',
    });
    await expect(edit).rejects.toMatchObject({ code: HomebrewErrorCodes.NOT_FOUND });
  });

  it('a stale edit of an entry of another kind answers not found', async () => {
    const edit = library([entry({ type: 'spell' })]).update('me', ITEM_ID, {
      name: 'y',
      updatedAt: '2026-12-13T11:00:00+00:00',
    });
    await expect(edit).rejects.toMatchObject({ code: HomebrewErrorCodes.NOT_FOUND });
  });
});

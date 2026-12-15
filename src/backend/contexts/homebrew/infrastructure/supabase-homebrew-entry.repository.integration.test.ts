import { beforeEach, describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';
import { HomebrewItems } from '../dnd5e/dnd5e-homebrew-items';
import { SupabaseHomebrewEntryRepository } from './supabase-homebrew-entry.repository';

const BLADE = {
  name: 'Moonblade',
  edition: '2024',
  category: 'weapon',
  weapon: {
    weaponCategory: 'martial',
    damage: { dice: '1d8', type: 'radiant' },
    properties: ['F'],
  },
} as const;

const CHECK_VIOLATION = '23514';
const PERMISSION_DENIED = '42501';

describe('homebrew_entries (Integration)', () => {
  let author: Awaited<ReturnType<typeof createSignedInClient>>;
  let stranger: Awaited<ReturnType<typeof createSignedInClient>>;
  let authorItems: HomebrewItems;
  let strangerItems: HomebrewItems;

  // The setup truncates every table before each test, users included
  beforeEach(async () => {
    author = await createSignedInClient('homebrew-author');
    stranger = await createSignedInClient('homebrew-stranger');
    authorItems = new HomebrewItems(new SupabaseHomebrewEntryRepository(author.client));
    strangerItems = new HomebrewItems(new SupabaseHomebrewEntryRepository(stranger.client));
  });

  it('guarda, lista, edita e arquiva o item do autor', async () => {
    const created = await authorItems.create(author.userId, { ...BLADE, name: 'Saved blade' });
    expect(created.key).toBe(`dnd5e:homebrew:item:${created.id}`);

    const listed = await authorItems.list(author.userId);
    expect(listed.map((i) => i.name)).toContain('Saved blade');

    const edited = await authorItems.update(author.userId, created.id, {
      ...BLADE,
      name: 'Saved blade',
      weapon: { ...BLADE.weapon, damage: { dice: '2d6', type: 'fire' } },
    });
    expect(edited.damage).toEqual({ dice: '2d6', type: 'fire' });
    expect(edited.homebrew!.updatedAt >= created.homebrew!.updatedAt).toBe(true);

    await authorItems.archive(author.userId, created.id);
    expect((await authorItems.list(author.userId)).map((i) => i.id)).not.toContain(created.id);
    // A sheet that uses it still reads it
    const [still] = await authorItems.findByKeys([created.key]);
    expect(still).toMatchObject({ name: 'Saved blade', homebrew: { archived: true } });
    // Archived means done: it can no longer be edited
    await expect(
      authorItems.update(author.userId, created.id, { ...BLADE, name: 'Changed' }),
    ).rejects.toMatchObject({ code: 'homebrew_error_not_found' });
  });

  it('edição de uma versão velha é recusada; a nova fica', async () => {
    const created = await authorItems.create(author.userId, BLADE);
    const loaded = created.homebrew!.updatedAt;
    await authorItems.update(author.userId, created.id, {
      ...BLADE,
      name: 'Sunblade',
      updatedAt: loaded,
    });
    await expect(
      authorItems.update(author.userId, created.id, {
        ...BLADE,
        name: 'Starblade',
        updatedAt: loaded,
      }),
    ).rejects.toMatchObject({ code: 'homebrew_error_stale' });
    expect((await authorItems.list(author.userId)).map((i) => i.name)).toEqual(['Sunblade']);
  });

  it('nome repetido entre os ativos é conflito; arquivado libera o nome', async () => {
    const first = await authorItems.create(author.userId, { ...BLADE, name: 'Twin' });
    await expect(
      authorItems.create(author.userId, { ...BLADE, name: ' twin ' }),
    ).rejects.toMatchObject({ code: 'homebrew_error_duplicate_name' });
    await authorItems.archive(author.userId, first.id);
    await expect(
      authorItems.create(author.userId, { ...BLADE, name: 'Twin' }),
    ).resolves.toBeTruthy();
  });

  it('outra pessoa não vê, não edita e não arquiva', async () => {
    const mine = await authorItems.create(author.userId, { ...BLADE, name: 'Private blade' });

    expect(await strangerItems.findByKeys([mine.key])).toEqual([]);
    expect((await strangerItems.list(stranger.userId)).map((i) => i.id)).not.toContain(mine.id);
    await expect(strangerItems.update(stranger.userId, mine.id, BLADE)).rejects.toMatchObject({
      code: 'homebrew_error_not_found',
    });
    await expect(strangerItems.archive(stranger.userId, mine.id)).rejects.toMatchObject({
      code: 'homebrew_error_not_found',
    });
    // Even asking with the author's id, RLS answers for the signed-in person
    await expect(strangerItems.update(author.userId, mine.id, BLADE)).rejects.toMatchObject({
      code: 'homebrew_error_not_found',
    });

    const [unchanged] = await authorItems.findByKeys([mine.key]);
    expect(unchanged).toMatchObject({ name: 'Private blade', homebrew: { archived: false } });
  });

  it('ninguém cria em nome de outra pessoa nem troca o dono', async () => {
    const { error } = await stranger.client.from('homebrew_entries').insert({
      owner_id: author.userId,
      system: 'dnd_5e',
      type: 'item',
      name: 'Forged',
      data: { edition: '2014', category: 'gear' },
    });
    expect(error?.code).toBe(PERMISSION_DENIED);

    const mine = await authorItems.create(author.userId, { ...BLADE, name: 'Kept owner' });
    const { error: ownerError } = await author.client
      .from('homebrew_entries')
      .update({ owner_id: stranger.userId } as never)
      .eq('id', mine.id);
    expect(ownerError?.code).toBe(PERMISSION_DENIED);
  });

  it('o app não apaga de verdade, e a chave pública não lê nada', async () => {
    const mine = await authorItems.create(author.userId, { ...BLADE, name: 'Not deleted' });
    const { error } = await author.client.from('homebrew_entries').delete().eq('id', mine.id);
    expect(error?.code).toBe(PERMISSION_DENIED);

    const { error: anonError } = await SupabaseFactory.createAnon()
      .from('homebrew_entries')
      .select('*')
      .limit(1);
    expect(anonError?.code).toBe(PERMISSION_DENIED);
  });

  it('o banco barra dados que não são objeto e nome vazio, mesmo sem passar pelo app', async () => {
    const { error: notObject } = await author.client.from('homebrew_entries').insert({
      owner_id: author.userId,
      system: 'dnd_5e',
      type: 'item',
      name: 'Array',
      data: [1, 2],
    });
    expect(notObject?.code).toBe(CHECK_VIOLATION);
    const { error: blank } = await author.client.from('homebrew_entries').insert({
      owner_id: author.userId,
      system: 'dnd_5e',
      type: 'item',
      name: '   ',
      data: {},
    });
    expect(blank?.code).toBe(CHECK_VIOLATION);
  });

  it('a conta apagada leva o homebrew junto', async () => {
    const leaving = await createSignedInClient('homebrew-leaving');
    const items = new HomebrewItems(new SupabaseHomebrewEntryRepository(leaving.client));
    const item = await items.create(leaving.userId, { ...BLADE, name: 'Gone' });

    const admin = SupabaseFactory.createAdmin();
    await admin.auth.admin.deleteUser(leaving.userId);
    const { data } = await admin.from('homebrew_entries').select('id').eq('id', item.id);
    expect(data).toEqual([]);
  });
});

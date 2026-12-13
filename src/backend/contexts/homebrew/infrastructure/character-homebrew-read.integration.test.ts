import { beforeEach, describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import {
  addMember,
  bring,
  createCharacter,
  createParty,
} from '../../../../../test/helpers/parties';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';
import { SupabaseCharacterRepository } from '../../characters/infrastructure/repositories/supabase-character.repository';
import { SupabaseRollFactsRepository } from '../../rolls/infrastructure/supabase-roll-facts.repository';
import { HomebrewItems } from '../dnd5e/dnd5e-homebrew-items';
import { SupabaseHomebrewEntryRepository } from './supabase-homebrew-entry.repository';

type Session = Awaited<ReturnType<typeof createSignedInClient>>;

const admin = () => SupabaseFactory.createAdmin();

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

const itemsOf = (session: Session) =>
  new HomebrewItems(new SupabaseHomebrewEntryRepository(session.client));

async function carry(session: Session, characterId: string, ref: string) {
  const { data: container, error } = await session.client
    .from('containers')
    .select('id')
    .eq('character_id', characterId)
    .eq('kind', 'backpack')
    .single();
  if (error) throw error;
  const added = await session.client
    .from('inventory_items')
    .insert({ container_id: container.id, item_ref: ref, quantity: 1 });
  if (added.error) throw added.error;
}

// Whoever may read a sheet reads the homebrew it carries, and nothing else of the owner's library
describe('Homebrew na ficha de outra pessoa (Integration)', () => {
  let gm: Session;
  let player: Session;
  let colleague: Session;
  let stranger: Session;
  let partyId: string;
  let characterId: string;
  let carried: { key: string; id: string };
  let kept: { key: string; id: string };

  beforeEach(async () => {
    gm = await createSignedInClient('hb-gm');
    player = await createSignedInClient('hb-player');
    colleague = await createSignedInClient('hb-colleague');
    stranger = await createSignedInClient('hb-stranger');
    partyId = await createParty(gm);
    await addMember(partyId, player.userId, 'active');
    await addMember(partyId, colleague.userId, 'active');
    characterId = await createCharacter(player.userId, { name: 'Arani' });
    await bring(player, partyId, characterId);

    carried = await itemsOf(player).create(player.userId, BLADE);
    kept = await itemsOf(player).create(player.userId, { ...BLADE, name: 'Secret blade' });
    await carry(player, characterId, carried.key);
  });

  it('o mestre da mesa lê o item que a ficha carrega', async () => {
    const [item] = await itemsOf(gm).findOnCharacter(characterId, [carried.key]);
    expect(item).toMatchObject({ key: carried.key, name: 'Moonblade', damage: { dice: '1d8' } });
  });

  it('o mestre não lê o resto da biblioteca, nem pela ficha nem direto', async () => {
    expect(await itemsOf(gm).findOnCharacter(characterId, [kept.key])).toEqual([]);
    expect(await itemsOf(gm).findByKeys([carried.key, kept.key])).toEqual([]);
    expect(await itemsOf(gm).list(gm.userId)).toEqual([]);
    const { data } = await gm.client.from('homebrew_entries').select('id');
    expect(data).toEqual([]);
  });

  it('o mestre de outra mesa do jogador não lê a ficha que não foi trazida para ela', async () => {
    // The player is at a second table, but this character was only brought to the first one
    const otherGm = await createSignedInClient('hb-other-gm');
    const otherParty = await createParty(otherGm, 'Outra mesa');
    await addMember(otherParty, player.userId, 'active');
    expect(await itemsOf(otherGm).findOnCharacter(characterId, [carried.key])).toEqual([]);
  });

  it('quem não é o mestre não lê, mesmo na mesa', async () => {
    expect(await itemsOf(colleague).findOnCharacter(characterId, [carried.key])).toEqual([]);
    expect(await itemsOf(stranger).findOnCharacter(characterId, [carried.key])).toEqual([]);
  });

  it('a ficha que sai da mesa deixa de abrir o item para o mestre', async () => {
    const { error } = await admin()
      .from('party_characters')
      .delete()
      .eq('party_id', partyId)
      .eq('character_id', characterId);
    if (error) throw error;
    expect(await itemsOf(gm).findOnCharacter(characterId, [carried.key])).toEqual([]);
  });

  it('a rolagem do mestre pela ficha leva o item equipado do jogador', async () => {
    const { error } = await player.client
      .from('inventory_items')
      .update({ equipped: true })
      .eq('item_ref', carried.key);
    if (error) throw error;
    const facts = new SupabaseRollFactsRepository(
      gm.client,
      new SupabaseCharacterRepository(gm.client),
      itemsOf(gm),
    );
    const { stacks } = await facts.load({ actorId: gm.userId, characterId });
    expect(stacks).toEqual([
      expect.objectContaining({ ref: carried.key, equipped: true, item: expect.anything() }),
    ]);
    expect(stacks[0].item).toMatchObject({ name: 'Moonblade', weaponCategory: 'martial' });
  });

  it('o dono lê pela ficha, inclusive depois de arquivar', async () => {
    await itemsOf(player).archive(player.userId, carried.id);
    const [item] = await itemsOf(player).findOnCharacter(characterId, [carried.key]);
    expect(item).toMatchObject({ name: 'Moonblade', homebrew: { archived: true } });
  });

  it('a ficha apagada e o baú da mesa não abrem nada', async () => {
    // The party chest has no character: a homebrew key written there resolves on no sheet
    const { data: chest } = await gm.client
      .from('containers')
      .select('id')
      .eq('party_id', partyId)
      .single();
    const { error: chestError } = await gm.client
      .from('inventory_items')
      .insert({ container_id: chest!.id, item_ref: kept.key, quantity: 1 });
    expect(chestError).toBeNull();
    expect(await itemsOf(gm).findOnCharacter(characterId, [kept.key])).toEqual([]);

    const { error } = await admin()
      .from('characters')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', characterId);
    expect(error).toBeNull();
    expect(await itemsOf(gm).findOnCharacter(characterId, [carried.key])).toEqual([]);
  });

  it('a chave de outra pessoa gravada na própria mochila não abre a entrada dela', async () => {
    // The Data API lets an owner write any ref in their own backpack: it must not unlock anything
    const own = await createCharacter(stranger.userId, { name: 'Ladra' });
    await carry(stranger, own, kept.key);
    expect(await itemsOf(stranger).findOnCharacter(own, [kept.key])).toEqual([]);
  });
});

describe('Limite de homebrew (Integration)', () => {
  let author: Session;

  beforeEach(async () => {
    author = await createSignedInClient('hb-limit');
  });

  const fill = async (count: number, archived: boolean) => {
    const rows = Array.from({ length: count }, (_, i) => ({
      owner_id: author.userId,
      system: 'dnd_5e',
      type: 'item',
      name: `${archived ? 'Old' : 'Item'} ${i}`,
      data: { edition: '2024', category: 'gear' },
      archived_at: archived ? new Date().toISOString() : null,
    }));
    const { error } = await admin().from('homebrew_entries').insert(rows);
    if (error) throw error;
  };

  it('arquivados não contam nos 200 ativos; desarquivar passa pelo limite', async () => {
    await fill(5, true);
    await fill(195, false);
    // 195 active: five more fit, then the limit
    for (let i = 0; i < 5; i += 1) {
      await itemsOf(author).create(author.userId, { ...BLADE, name: `New ${i}` });
    }
    await expect(
      itemsOf(author).create(author.userId, { ...BLADE, name: 'One too many' }),
    ).rejects.toMatchObject({ code: 'homebrew_error_limit_reached' });

    const { data: old } = await author.client
      .from('homebrew_entries')
      .select('id')
      .not('archived_at', 'is', null)
      .limit(1)
      .single();
    const { error } = await author.client
      .from('homebrew_entries')
      .update({ archived_at: null })
      .eq('id', old!.id);
    expect(error?.message).toBe('homebrew_limit_reached');
  });
});

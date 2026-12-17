import { beforeEach, describe, expect, it } from 'vitest';

import { Contexts } from '@backend/shared/providers/contexts';

import { SupabaseFactory } from '@lib/supabase';

import {
  addMember,
  bring,
  createCharacter,
  createParty,
} from '../../../../../test/helpers/parties';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';

type Session = Awaited<ReturnType<typeof createSignedInClient>>;

const admin = () => SupabaseFactory.createAdmin();
const PLUS1 = 'dnd5e:srd-5.1:item:1-armor';
const CHAIN = 'dnd5e:srd-5.1:item:chain-mail';
const LEATHER = 'dnd5e:srd-5.1:item:leather-armor';
const appOf = (session: Session) =>
  new Contexts({ get: (() => session.client) as ConstructorParameters<typeof Contexts>[0]['get'] });

const rows = async (containerId: string) => {
  const { data, error } = await admin()
    .from('inventory_items')
    .select('id, item_ref, base_item_ref, quantity, equipped')
    .eq('container_id', containerId)
    .order('item_ref')
    .order('base_item_ref', { nullsFirst: false });
  if (error) throw error;
  return data;
};

// AC-M, design B: the armor a generic magic armor is made of is the entry's (base_item_ref), and
// the app reads each entry by item and base (20261217120000_inventory_item_base.sql).
describe('a armadura de que a armadura mágica é feita, pelo app (Integration)', () => {
  let player: Session;
  let gm: Session;
  let arani: string;
  let backpack: string;
  let partyId: string;

  const choose = (itemId: string, base: string, key = crypto.randomUUID()) =>
    appOf(player).character.setItemArmorBase(arani, player.userId, itemId, { base, key });

  const add = async (quantity: number, equipped: boolean, ref = PLUS1) => {
    const added = await appOf(player).character.addItem(arani, player.userId, {
      ref,
      containerId: backpack,
      quantity,
    });
    if (equipped)
      await appOf(player).character.setItemEquipped(arani, player.userId, added.id, true);
    return added.id;
  };

  beforeEach(async () => {
    player = await createSignedInClient('player');
    gm = await createSignedInClient('gm');
    arani = await createCharacter(player.userId, { name: 'Arani' });
    const { containers } = await appOf(player).character.getInventory(arani, player.userId);
    backpack = containers.find(({ kind }) => kind === 'backpack')!.id;
    partyId = await createParty(gm);
    await addMember(partyId, player.userId, 'active');
    await bring(player, partyId, arani);
  });

  it('a única muda no lugar, equipada; o pedido repetido devolve a mesma', async () => {
    const id = await add(1, true);
    const key = crypto.randomUUID();

    const saved = await choose(id, CHAIN, key);
    expect(saved).toMatchObject({ id, ref: PLUS1, base: CHAIN, equipped: true });
    expect(saved.item).toMatchObject({ key: PLUS1, ac: 16, armorBase: { chosen: CHAIN } });
    await expect(choose(id, CHAIN, key)).resolves.toMatchObject({ id, base: CHAIN });
    expect(await rows(backpack)).toEqual([
      { id, item_ref: PLUS1, base_item_ref: CHAIN, quantity: 1, equipped: true },
    ]);
  });

  it('duas +1 de cota e de couro no mesmo lugar: a leitura dá a cada uma a sua CA (F1)', async () => {
    const id = await add(3, false);
    await choose(id, CHAIN);
    await choose(id, LEATHER);
    await choose(id, CHAIN);
    expect(
      (await rows(backpack)).map(({ base_item_ref, quantity }) => [base_item_ref, quantity]),
    ).toEqual([
      [CHAIN, 2],
      [LEATHER, 1],
    ]);
    const { items } = await appOf(player).character.getInventory(arani, player.userId, 'en');
    expect(
      items
        .map(({ base, quantity, item }) => [base, quantity, item?.name, item?.ac])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    ).toEqual([
      [CHAIN, 2, '+1 Armor (Chain Mail)', 16],
      [LEATHER, 1, '+1 Armor (Leather Armor)', 11],
    ]);
  });

  it('uma armadura que o item não aceita é recusada, ao escolher e ao adicionar', async () => {
    const id = await add(1, false);
    for (const base of ['dnd5e:srd-5.1:item:shield', 'dnd5e:srd-5.2:item:chain-mail']) {
      await expect(choose(id, base)).rejects.toMatchObject({
        message: 'character_error_item_base_not_allowed',
      });
    }
    await expect(
      appOf(player).character.addItem(arani, player.userId, {
        ref: 'dnd5e:srd-5.1:item:rope-hempen-50-feet',
        containerId: backpack,
        quantity: 1,
        base: CHAIN,
      }),
    ).rejects.toMatchObject({ message: 'character_error_item_base_not_allowed' });
    await expect(
      appOf(player).character.setItemArmorBase(arani, gm.userId, id, {
        base: CHAIN,
        key: crypto.randomUUID(),
      }),
    ).rejects.toThrow();
    expect(await rows(backpack)).toEqual([
      { id, item_ref: PLUS1, base_item_ref: null, quantity: 1, equipped: false },
    ]);
  });

  it('a escolha segue a entrada: desequipar, equipar, desfazer, duplicar e o baú da mesa', async () => {
    const { id } = await choose(await add(1, true), CHAIN);
    const { character } = appOf(player);
    await character.setItemEquipped(arani, player.userId, id, false);
    await character.setItemEquipped(arani, player.userId, id, true);
    expect(await rows(backpack)).toMatchObject([{ base_item_ref: CHAIN, equipped: true }]);

    // The undo of a removal sends the base back
    await character.removeItem(arani, player.userId, id);
    const back = await character.addItem(arani, player.userId, {
      ref: PLUS1,
      containerId: backpack,
      quantity: 1,
      equipped: true,
      base: CHAIN,
    });
    expect(back).toMatchObject({ base: CHAIN, equipped: true, item: { ac: 16 } });

    const { data: copyId, error } = await player.client.rpc('duplicate_character', {
      p_character_id: arani,
      p_name: 'Arani (cópia)',
    });
    if (error) throw error;
    const copy = await appOf(player).character.getInventory(copyId, player.userId);
    expect(copy.items).toMatchObject([{ ref: PLUS1, base: CHAIN, item: { ac: 16 } }]);

    // To the party chest (the Data API's move): the base goes with it, not worn
    const chest = await appOf(gm).character.getPartyChest(partyId);
    const { error: moveError } = await player.client.rpc('move_inventory_item', {
      p_owner_id: arani,
      p_item_id: back.id,
      p_container_id: chest.containers[0].id,
      p_quantity: 1,
      p_key: crypto.randomUUID(),
    });
    if (moveError) throw moveError;
    const after = await appOf(gm).character.getPartyChest(partyId, 'en');
    expect(after.items).toMatchObject([
      {
        ref: PLUS1,
        base: CHAIN,
        equipped: false,
        item: { name: '+1 Armor (Chain Mail)', ac: 16, armorBase: { chosen: CHAIN } },
      },
    ]);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import { snapshotAroundMigration } from '../../../../../test/helpers/migration';
import {
  addMember,
  bring,
  createCharacter,
  createParty,
} from '../../../../../test/helpers/parties';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';

type Session = Awaited<ReturnType<typeof createSignedInClient>>;

const admin = () => SupabaseFactory.createAdmin();
const dagger = 'dnd5e:srd-5.1:item:dagger';
const MIGRATION = '20261208120000_inventory_equipped.sql';

const containerOf = async (characterId: string, kind: 'backpack' | 'coin_pouch') => {
  const { data, error } = await admin()
    .from('containers')
    .select('id')
    .eq('character_id', characterId)
    .eq('kind', kind)
    .single();
  if (error) throw error;
  return data.id;
};

const chestOfParty = async (partyId: string) => {
  const { data, error } = await admin()
    .from('containers')
    .select('id')
    .eq('party_id', partyId)
    .eq('kind', 'party_chest')
    .single();
  if (error) throw error;
  return data.id;
};

const entry = async (id: string) => {
  const { data, error } = await admin()
    .from('inventory_items')
    .select('container_id, item_ref, quantity, equipped')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
};

const entriesIn = async (containerId: string) => {
  const { data, error } = await admin()
    .from('inventory_items')
    .select('id, item_ref, quantity, equipped')
    .eq('container_id', containerId)
    .order('item_ref');
  if (error) throw error;
  return data;
};

// Desenho de rolagens, seção 5, tabela "Ciclo de vida do equipped": uma linha por teste.
describe('itens equipados (Integration)', () => {
  let player: Session;
  let gm: Session;
  let partyId: string;
  let arani: string;
  let backpack: string;
  let chest: string;
  let otherBackpack: string;
  let partyChest: string;

  /** A stack straight through the service role. */
  const put = async (containerId: string, quantity: number, equipped: boolean, ref = dagger) => {
    const { data, error } = await admin()
      .from('inventory_items')
      .insert({ container_id: containerId, item_ref: ref, quantity, equipped })
      .select('id')
      .single();
    if (error) throw error;
    return data.id;
  };

  const move = (itemId: string, to: string, quantity: number, owner = arani, session = player) =>
    session.client.rpc('move_inventory_item', {
      p_owner_id: owner,
      p_item_id: itemId,
      p_container_id: to,
      p_quantity: quantity,
      p_key: crypto.randomUUID(),
    });

  beforeEach(async () => {
    player = await createSignedInClient('player');
    gm = await createSignedInClient('gm');
    partyId = await createParty(gm);
    await addMember(partyId, player.userId, 'active');
    arani = await createCharacter(player.userId, { name: 'Arani' });
    const brisa = await createCharacter(player.userId, { name: 'Brisa' });
    await bring(player, partyId, arani);
    backpack = await containerOf(arani, 'backpack');
    otherBackpack = await containerOf(brisa, 'backpack');
    partyChest = await chestOfParty(partyId);
    const { data, error } = await admin()
      .from('containers')
      .insert({ character_id: arani, kind: 'chest', position: 2 })
      .select('id')
      .single();
    if (error) throw error;
    chest = data.id;
  });

  describe('a coluna', () => {
    it('uma entrada nova sem equipped lê false', async () => {
      const { data, error } = await player.client
        .from('inventory_items')
        .insert({ container_id: backpack, item_ref: dagger, quantity: 1 })
        .select('equipped')
        .single();
      expect(error).toBeNull();
      expect(data?.equipped).toBe(false);
    });

    it('a migração rodada de novo não muda nenhuma entrada nem ficha', async () => {
      await put(backpack, 3, true);
      await put(chest, 1, false, 'dnd5e:srd-5.1:item:rope-hempen-50-feet');
      const owner = player.userId;
      const { before, once, twice } = snapshotAroundMigration(
        MIGRATION,
        `SELECT json_build_object(
          'items', (SELECT json_agg(row_to_json(i) ORDER BY i.id)
            FROM public.inventory_items AS i
            JOIN public.containers AS c ON c.id = i.container_id
            JOIN public.characters AS ch ON ch.id = c.character_id
            WHERE ch.owner_id = '${owner}'),
          'characters', (SELECT json_agg(row_to_json(ch) ORDER BY ch.id)
            FROM public.characters AS ch WHERE ch.owner_id = '${owner}'))`,
      );
      expect((before as { items: unknown[] }).items).toHaveLength(2);
      expect(once).toEqual(before);
      expect(twice).toEqual(before);
    });

    it('o mestre não equipa a pilha do personagem do jogador', async () => {
      const id = await put(backpack, 1, false);
      await gm.client.from('inventory_items').update({ equipped: true }).eq('id', id);
      expect((await entry(id))?.equipped).toBe(false);
    });
  });

  describe('mover', () => {
    it('para outro lugar do mesmo personagem: mantém', async () => {
      const id = await put(backpack, 2, true);
      const { data, error } = await move(id, chest, 2);
      expect(error).toBeNull();
      expect(data).toMatchObject({ id, container_id: chest, quantity: 2, equipped: true });
    });

    it('para o baú da mesa: vira false', async () => {
      const id = await put(backpack, 2, true);
      const { data, error } = await move(id, partyChest, 2);
      expect(error).toBeNull();
      expect(data).toMatchObject({ container_id: partyChest, equipped: false });
    });

    it('para outro personagem: vira false', async () => {
      const id = await put(backpack, 2, true);
      const { data, error } = await move(id, otherBackpack, 2);
      expect(error).toBeNull();
      expect(data).toMatchObject({ container_id: otherBackpack, equipped: false });
    });

    it('um UPDATE direto de container_id segue a mesma regra', async () => {
      const toChest = await put(backpack, 1, true);
      const toOther = await put(chest, 1, true);
      const toOwn = await put(backpack, 1, true, 'dnd5e:srd-5.1:item:club');

      await player.client
        .from('inventory_items')
        .update({ container_id: partyChest })
        .eq('id', toChest);
      await player.client
        .from('inventory_items')
        .update({ container_id: otherBackpack })
        .eq('id', toOther);
      await player.client.from('inventory_items').update({ container_id: chest }).eq('id', toOwn);

      expect((await entry(toChest))?.equipped).toBe(false);
      expect((await entry(toOther))?.equipped).toBe(false);
      expect((await entry(toOwn))?.equipped).toBe(true);
    });

    it('no baú da mesa nunca fica equipado', async () => {
      const id = await put(partyChest, 1, true);
      expect((await entry(id))?.equipped).toBe(false);
      await player.client.from('inventory_items').update({ equipped: true }).eq('id', id);
      expect((await entry(id))?.equipped).toBe(false);
    });

    it('na algibeira também não', async () => {
      const id = await put(await containerOf(arani, 'coin_pouch'), 1, true);
      expect((await entry(id))?.equipped).toBe(false);
    });

    it('parte da pilha: a nova linha segue o destino, a de origem mantém', async () => {
      const id = await put(backpack, 5, true);

      const sameCharacter = await move(id, chest, 2);
      expect(sameCharacter.error).toBeNull();
      expect(sameCharacter.data).toMatchObject({
        container_id: chest,
        quantity: 2,
        equipped: true,
      });

      const toParty = await move(id, partyChest, 1);
      expect(toParty.error).toBeNull();
      expect(toParty.data).toMatchObject({
        container_id: partyChest,
        quantity: 1,
        equipped: false,
      });

      expect(await entry(id)).toMatchObject({
        container_id: backpack,
        quantity: 2,
        equipped: true,
      });
    });

    it('juntar no mesmo personagem: true se qualquer uma estava equipada', async () => {
      const from = await put(backpack, 2, true);
      const there = await put(chest, 3, false);
      const { data, error } = await move(from, chest, 2);
      expect(error).toBeNull();
      expect(data).toMatchObject({ id: there, quantity: 5, equipped: true });
      expect(await entry(from)).toBeNull();
      expect(await entriesIn(chest)).toHaveLength(1);
    });

    it('juntar só parte: a origem fica com o resto e mantém', async () => {
      const from = await put(backpack, 4, false);
      const there = await put(chest, 1, true);
      const { data, error } = await move(from, chest, 1);
      expect(error).toBeNull();
      expect(data).toMatchObject({ id: there, quantity: 2, equipped: true });
      expect(await entry(from)).toMatchObject({ quantity: 3, equipped: false });
    });

    it('juntar no baú da mesa ou noutro personagem: false', async () => {
      const toParty = await put(backpack, 1, true);
      await put(partyChest, 1, false);
      const party = await move(toParty, partyChest, 1);
      expect(party.data).toMatchObject({ quantity: 2, equipped: false });

      const toOther = await put(chest, 1, true);
      const theirs = await put(otherBackpack, 1, true);
      const other = await move(toOther, otherBackpack, 1);
      expect(other.data).toMatchObject({ id: theirs, quantity: 2, equipped: false });
    });

    it('não move mais do que tem nem passa de 9999 no destino', async () => {
      const id = await put(backpack, 2, true);
      expect((await move(id, chest, 3)).error?.message).toBe('item_quantity_conflict');
      expect((await move(id, chest, 0)).error?.message).toBe('item_quantity_conflict');

      await put(chest, 9999, false);
      expect((await move(id, chest, 1)).error?.message).toBe('item_quantity_limit');
      expect(await entry(id)).toMatchObject({ quantity: 2, equipped: true });
    });

    it('entrada de outro dono: null, sem mexer', async () => {
      const id = await put(backpack, 1, true);
      const stranger = await createSignedInClient('stranger');
      const { data, error } = await move(id, chest, 1, arani, stranger);
      expect(error).toBeNull();
      // A null row comes through the Data API as a row of nulls
      expect(data?.id ?? null).toBeNull();
      expect(await entry(id)).toMatchObject({ container_id: backpack, equipped: true });
    });

    it('chave repetida não move de novo', async () => {
      const id = await put(backpack, 4, true);
      const args = {
        p_owner_id: arani,
        p_item_id: id,
        p_container_id: chest,
        p_quantity: 1,
        p_key: crypto.randomUUID(),
      };
      await player.client.rpc('move_inventory_item', args);
      const again = await player.client.rpc('move_inventory_item', args);
      expect(again.data).toMatchObject({ container_id: chest, quantity: 1 });
      expect(await entry(id)).toMatchObject({ quantity: 3 });
    });

    it('a chave pública não chama a função', async () => {
      const anon = SupabaseFactory.createAnon();
      const { error } = await anon.rpc('move_inventory_item', {
        p_owner_id: arani,
        p_item_id: crypto.randomUUID(),
        p_container_id: chest,
        p_quantity: 1,
        p_key: crypto.randomUUID(),
      });
      expect(error).not.toBeNull();
    });
  });

  describe('remover e desfazer', () => {
    const addOnce = (equipped: boolean, key = crypto.randomUUID()) =>
      player.client.rpc('add_inventory_item_once', {
        p_container_id: backpack,
        p_item_ref: dagger,
        p_quantity: 2,
        p_key: key,
        p_equipped: equipped,
      });

    it('desfazer devolve a pilha como estava, equipada', async () => {
      const id = await put(backpack, 2, true);
      await player.client.from('inventory_items').delete().eq('id', id);

      const { data, error } = await addOnce(true);
      expect(error).toBeNull();
      expect(data).toMatchObject({ item_ref: dagger, quantity: 2, equipped: true });
    });

    it('somando a uma pilha que voltou: equipada se qualquer uma estava', async () => {
      await put(backpack, 1, false);
      const { data } = await addOnce(true);
      expect(data).toMatchObject({ quantity: 3, equipped: true });
    });

    it('chave repetida não soma de novo', async () => {
      const key = crypto.randomUUID();
      await addOnce(true, key);
      const { data } = await addOnce(true, key);
      expect(data).toMatchObject({ quantity: 2, equipped: true });
    });

    it('a função de quatro parâmetros, do app publicado, continua igual', async () => {
      const { data, error } = await player.client.rpc('add_inventory_item_once', {
        p_container_id: backpack,
        p_item_ref: dagger,
        p_quantity: 1,
        p_key: crypto.randomUUID(),
      });
      expect(error).toBeNull();
      expect(data).toMatchObject({ quantity: 1, equipped: false });
    });
  });

  describe('duplicar', () => {
    it('a cópia leva o equipado de cada pilha', async () => {
      await put(backpack, 1, true);
      await put(chest, 2, false);

      const { data: copyId, error } = await player.client.rpc('duplicate_character', {
        p_character_id: arani,
        p_name: 'Arani (cópia)',
      });
      if (error) throw error;

      const { data } = await admin()
        .from('containers')
        .select('kind, inventory_items(item_ref, quantity, equipped)')
        .eq('character_id', copyId)
        .neq('kind', 'coin_pouch')
        .order('position');
      expect(data).toEqual([
        { kind: 'backpack', inventory_items: [{ item_ref: dagger, quantity: 1, equipped: true }] },
        { kind: 'chest', inventory_items: [{ item_ref: dagger, quantity: 2, equipped: false }] },
      ]);
    });
  });
});

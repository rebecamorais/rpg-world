import { execFileSync } from 'node:child_process';
import { beforeEach, describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import { snapshotAroundMigration } from '../../../../../test/helpers/migration';
import {
  addMember,
  bring,
  createCharacter,
  createParty,
  whileTransactionOpen,
} from '../../../../../test/helpers/parties';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';

type Session = Awaited<ReturnType<typeof createSignedInClient>>;

const admin = () => SupabaseFactory.createAdmin();
const MIGRATION = '20261217120000_inventory_item_base.sql';
const PLUS1 = 'dnd5e:srd-5.1:item:1-armor';
const CHAIN = 'dnd5e:srd-5.1:item:chain-mail';
const LEATHER = 'dnd5e:srd-5.1:item:leather-armor';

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

/** The stacks in a container, as (item, base, quantity, equipped), ordered. */
const stacks = async (containerId: string) => {
  const { data, error } = await admin()
    .from('inventory_items')
    .select('id, item_ref, base_item_ref, quantity, equipped')
    .eq('container_id', containerId)
    .order('item_ref')
    .order('base_item_ref', { nullsFirst: false });
  if (error) throw error;
  return data;
};
const shape = async (containerId: string) =>
  (await stacks(containerId)).map(({ item_ref, base_item_ref, quantity, equipped }) => [
    item_ref,
    base_item_ref,
    quantity,
    equipped,
  ]);

/** Waits (polling the database, bounded) until `count` requests queue for an advisory lock. */
async function untilWaitingOnAdvisoryLock(count: number) {
  const deadline = Date.now() + 1000;
  for (;;) {
    const waiting = Number(
      execFileSync(
        'docker',
        ['exec', '-i', 'supabase_db_rpg-world-test', 'psql', '-U', 'postgres', '-At'],
        {
          input: "SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND NOT granted;",
          encoding: 'utf8',
        },
      ).trim(),
    );
    if (waiting >= count) return;
    if (Date.now() > deadline) throw new Error(`${waiting} of ${count} waiting on the owner lock`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

// AC-M, design B: the base an entry's magic armor is made of is part of the stack's identity
// (container, item, base). Every database path keeps stacks of different bases apart.
describe('a armadura de que a entrada é feita (Integration)', () => {
  let player: Session;
  let gm: Session;
  let arani: string;
  let backpack: string;
  let chest: string;
  let partyId: string;
  let partyChest: string;

  /** A stack straight through the service role. */
  const put = async (
    containerId: string,
    quantity: number,
    base: string | null,
    equipped = false,
    ref = PLUS1,
  ) => {
    const { data, error } = await admin()
      .from('inventory_items')
      .insert({ container_id: containerId, item_ref: ref, base_item_ref: base, quantity, equipped })
      .select('id')
      .single();
    if (error) throw error;
    return data.id;
  };

  const addWithBase = (base: string | null, quantity = 1, key = crypto.randomUUID()) =>
    player.client.rpc('add_inventory_item_once', {
      p_container_id: backpack,
      p_item_ref: PLUS1,
      p_quantity: quantity,
      p_key: key,
      p_equipped: false,
      p_base_item_ref: base as string,
    });

  const setBase = (
    itemId: string,
    base: string | null,
    key = crypto.randomUUID(),
    session = player,
    owner = arani,
  ) =>
    session.client.rpc('set_inventory_item_base', {
      p_owner_id: owner,
      p_item_id: itemId,
      p_base_item_ref: base as string,
      p_key: key,
    });

  const move = (itemId: string, to: string, quantity: number, owner = arani) =>
    player.client.rpc('move_inventory_item', {
      p_owner_id: owner,
      p_item_id: itemId,
      p_container_id: to,
      p_quantity: quantity,
      p_key: crypto.randomUUID(),
    });

  /** Fills the character with `count` entries in all (other items), besides what is there. */
  const fillTo = async (count: number) => {
    const { count: now } = await admin()
      .from('inventory_items')
      .select('id', { count: 'exact', head: true })
      .in('container_id', [backpack, chest]);
    const rows = Array.from({ length: count - (now ?? 0) }, (_, i) => ({
      container_id: chest,
      item_ref: `dnd5e:srd-5.1:item:filler-${i}`,
      quantity: 1,
    }));
    const { error } = await admin().from('inventory_items').insert(rows);
    if (error) throw error;
  };

  beforeEach(async () => {
    player = await createSignedInClient('player');
    gm = await createSignedInClient('gm');
    arani = await createCharacter(player.userId, { name: 'Arani' });
    backpack = await containerOf(arani, 'backpack');
    const { data, error } = await admin()
      .from('containers')
      .insert({ character_id: arani, kind: 'chest', position: 2 })
      .select('id')
      .single();
    if (error) throw error;
    chest = data.id;
    partyId = await createParty(gm);
    await addMember(partyId, player.userId, 'active');
    await bring(player, partyId, arani);
    const found = await admin()
      .from('containers')
      .select('id')
      .eq('party_id', partyId)
      .eq('kind', 'party_chest')
      .single();
    if (found.error) throw found.error;
    partyChest = found.data.id;
  });

  describe('a coluna e as regras', () => {
    it('a migração rodada de novo não muda nenhuma entrada', async () => {
      await put(backpack, 2, CHAIN, true);
      await put(backpack, 1, null);
      const owner = player.userId;
      const { before, once, twice } = snapshotAroundMigration(
        MIGRATION,
        `SELECT json_agg(row_to_json(i) ORDER BY i.id)
          FROM public.inventory_items AS i
          JOIN public.containers AS c ON c.id = i.container_id
          JOIN public.characters AS ch ON ch.id = c.character_id
          WHERE ch.owner_id = '${owner}'`,
      );
      expect(before).toHaveLength(2);
      expect(once).toEqual(before);
      expect(twice).toEqual(before);
    });

    it('item com @ e base fora do formato são recusados (23514)', async () => {
      const decorated = await player.client
        .from('inventory_items')
        .insert({ container_id: backpack, item_ref: `${PLUS1}@chain-mail`, quantity: 1 });
      expect(decorated.error?.code).toBe('23514');
      const bare = await player.client.from('inventory_items').insert({
        container_id: backpack,
        item_ref: PLUS1,
        base_item_ref: 'chain-mail',
        quantity: 1,
      });
      expect(bare.error?.code).toBe('23514');
    });

    it('a base não muda por um UPDATE direto, só pela função', async () => {
      const id = await put(backpack, 1, null);
      const direct = await player.client
        .from('inventory_items')
        .update({ base_item_ref: CHAIN })
        .eq('id', id);
      expect(direct.error?.message).toBe('item_base_immutable');
      const asAdmin = await admin()
        .from('inventory_items')
        .update({ base_item_ref: CHAIN })
        .eq('id', id);
      expect(asAdmin.error?.message).toBe('item_base_immutable');
      expect(await shape(backpack)).toEqual([[PLUS1, null, 1, false]]);
    });

    it('a mesma pilha duas vezes (mesmo item e mesma base) é recusada', async () => {
      await put(backpack, 1, CHAIN);
      await expect(put(backpack, 1, CHAIN)).rejects.toMatchObject({ code: '23505' });
      await put(backpack, 1, null);
      await expect(put(backpack, 1, null)).rejects.toMatchObject({ code: '23505' });
    });

    it('toda função que conhece a pilha também conhece a base (F4)', async () => {
      const stdout = execFileSync(
        'docker',
        ['exec', '-i', 'supabase_db_rpg-world-test', 'psql', '-U', 'postgres', '-At'],
        {
          input: `SELECT n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'
              FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname IN ('public', 'private')
                AND p.prosrc ILIKE '%inventory_items%' AND p.prosrc ILIKE '%item_ref%'
                AND p.prosrc NOT ILIKE '%base_item_ref%'
              ORDER BY 1;
              SELECT 'old-target:' || p.proname FROM pg_proc p
              WHERE p.prosrc ~* 'ON\\s+CONFLICT\\s*\\(\\s*"?container_id"?\\s*,\\s*"?item_ref"?\\s*\\)';`,
          encoding: 'utf8',
        },
      );
      // Reads homebrew by the plain item key; a base is never a homebrew entry
      const allowed = ['public.character_homebrew_entries(p_character_id uuid, p_ids uuid[])'];
      expect(stdout.trim().split('\n').filter(Boolean)).toEqual(allowed);
    });
  });

  describe('adicionar', () => {
    it('a função antiga soma só na pilha sem base, e deixa a com base como está', async () => {
      await put(backpack, 1, CHAIN);
      for (let i = 0; i < 2; i++) {
        const { error } = await player.client.rpc('add_inventory_item', {
          p_container_id: backpack,
          p_item_ref: PLUS1,
          p_quantity: 1,
        });
        expect(error).toBeNull();
      }
      expect(await shape(backpack)).toEqual([
        [PLUS1, CHAIN, 1, false],
        [PLUS1, null, 2, false],
      ]);
    });

    it('com a base, soma só na mesma base: cota e couro ficam duas', async () => {
      await addWithBase(CHAIN);
      await addWithBase(LEATHER);
      await addWithBase(CHAIN, 2);
      expect(await shape(backpack)).toEqual([
        [PLUS1, CHAIN, 3, false],
        [PLUS1, LEATHER, 1, false],
      ]);
    });

    it('chave repetida, com e sem base, devolve a pilha certa sem somar', async () => {
      await put(backpack, 1, CHAIN);
      const key = crypto.randomUUID();
      const first = await addWithBase(null, 1, key);
      const again = await addWithBase(null, 1, key);
      expect(again.data).toMatchObject({ id: first.data?.id, base_item_ref: null, quantity: 1 });

      for (const old of [
        { p_key: crypto.randomUUID() },
        { p_key: crypto.randomUUID(), p_equipped: true },
      ]) {
        const args = { p_container_id: backpack, p_item_ref: PLUS1, p_quantity: 1, ...old };
        await player.client.rpc('add_inventory_item_once', args as never);
        const replay = await player.client.rpc('add_inventory_item_once', args as never);
        expect(replay.data).toMatchObject({ base_item_ref: null });
      }
      expect(await shape(backpack)).toEqual([
        [PLUS1, CHAIN, 1, false],
        [PLUS1, null, 3, true],
      ]);
    });

    it('com 500 entradas, uma base nova de um item que já está conta como entrada nova', async () => {
      await put(backpack, 1, null);
      await fillTo(500);
      const { error } = await addWithBase(CHAIN);
      expect(error?.message).toBe('item_limit');
      // Adding to the stack that is there is no new entry
      const merged = await addWithBase(null);
      expect(merged.error).toBeNull();
    });
  });

  // The limit trigger takes the owner's advisory lock and then a KEY SHARE on the stack an add
  // joins. A move or a base change that took the stack's row first and the owner lock second
  // deadlocked with such an add (40P01): both now take the owner lock first. The owner lock is held
  // by an open transaction so the add is surely queued before the other call starts.
  describe('com uma soma na mesma pilha, ao mesmo tempo', () => {
    const ownerLock = () =>
      `SELECT pg_advisory_xact_lock(hashtext('inventory_items'), hashtext('${arani}'))`;
    const addPlain = () =>
      player.client.rpc('add_inventory_item', {
        p_container_id: backpack,
        p_item_ref: PLUS1,
        p_quantity: 1,
      });

    it('uma unidade da pilha ganha uma base: as duas terminam', async () => {
      const stack = await put(backpack, 2, null);
      const { result } = await whileTransactionOpen(ownerLock(), async () => {
        // A Data API call is only sent once something waits on it
        const add = Promise.resolve(addPlain());
        await untilWaitingOnAdvisoryLock(1);
        return Promise.all([add, setBase(stack, CHAIN)]);
      });
      expect(result.map(({ error }) => error?.code ?? null)).toEqual([null, null]);
      expect(await shape(backpack)).toEqual([
        [PLUS1, CHAIN, 1, false],
        [PLUS1, null, 2, false],
      ]);
    });

    it('parte da pilha vai para o baú: as duas terminam', async () => {
      const stack = await put(backpack, 2, null);
      const { result } = await whileTransactionOpen(ownerLock(), async () => {
        // A Data API call is only sent once something waits on it
        const add = Promise.resolve(addPlain());
        await untilWaitingOnAdvisoryLock(1);
        return Promise.all([add, move(stack, chest, 1)]);
      });
      expect(result.map(({ error }) => error?.code ?? null)).toEqual([null, null]);
      expect([await shape(backpack), await shape(chest)]).toEqual([
        [[PLUS1, null, 2, false]],
        [[PLUS1, null, 1, false]],
      ]);
    });
  });

  describe('mover e duplicar', () => {
    it('inteira e parte, na mochila e no baú: a base vai junto e só junta na mesma base', async () => {
      const chain = await put(backpack, 3, CHAIN, true);
      // Only stacks of other bases there: a move that ignored the base would join one of them
      await put(chest, 1, LEATHER);
      await put(chest, 1, null);

      expect((await move(chain, chest, 2)).error).toBeNull();
      expect(await shape(chest)).toEqual([
        [PLUS1, CHAIN, 2, true],
        [PLUS1, LEATHER, 1, false],
        [PLUS1, null, 1, false],
      ]);
      expect(await shape(backpack)).toEqual([[PLUS1, CHAIN, 1, true]]);

      expect((await move(chain, chest, 1)).error).toBeNull();
      expect(await shape(backpack)).toEqual([]);
      expect(await shape(chest)).toEqual([
        [PLUS1, CHAIN, 3, true],
        [PLUS1, LEATHER, 1, false],
        [PLUS1, null, 1, false],
      ]);
    });

    it('a mesma chave de novo devolve o resultado da primeira, mesmo quando a entrada de origem sumiu', async () => {
      const keyed = (itemId: string, to: string, quantity: number, key: string) =>
        player.client.rpc('move_inventory_item', {
          p_owner_id: arani,
          p_item_id: itemId,
          p_container_id: to,
          p_quantity: quantity,
          p_key: key,
        });

      // The whole entry joins the stack there: the entry it started from is gone
      const source = await put(backpack, 2, CHAIN, true);
      const target = await put(chest, 1, CHAIN);
      const joined = crypto.randomUUID();
      const first = await keyed(source, chest, 2, joined);
      expect(first.data).toMatchObject({ id: target, quantity: 3 });
      const again = await keyed(source, chest, 2, joined);
      expect(again.error).toBeNull();
      expect(again.data).toEqual(first.data);

      // A part moves into a new entry: the retry answers it and moves nothing more
      const split = await put(backpack, 3, LEATHER);
      const parted = crypto.randomUUID();
      const once = await keyed(split, chest, 1, parted);
      const twice = await keyed(split, chest, 1, parted);
      expect(twice.error).toBeNull();
      expect(twice.data).toEqual(once.data);
      expect(await shape(backpack)).toEqual([[PLUS1, LEATHER, 2, false]]);
      expect(await shape(chest)).toEqual([
        [PLUS1, CHAIN, 3, true],
        [PLUS1, LEATHER, 1, false],
      ]);

      // A new key is a new move, as before
      const fresh = await keyed(split, chest, 1, crypto.randomUUID());
      expect(fresh.error).toBeNull();
      expect(await shape(backpack)).toEqual([[PLUS1, LEATHER, 1, false]]);
    });

    it('a mesma chave ao mesmo tempo: uma só move, as duas respondem a mesma entrada', async () => {
      for (let round = 0; round < 5; round++) {
        await admin().from('inventory_items').delete().in('container_id', [backpack, chest]);
        const source = await put(backpack, 1, CHAIN);
        await put(chest, 1, CHAIN);
        const key = crypto.randomUUID();
        const call = () =>
          player.client.rpc('move_inventory_item', {
            p_owner_id: arani,
            p_item_id: source,
            p_container_id: chest,
            p_quantity: 1,
            p_key: key,
          });
        const [a, b] = await Promise.all([call(), call()]);
        expect([a.error, b.error]).toEqual([null, null]);
        expect(a.data).toEqual(b.data);
        expect(await shape(backpack)).toEqual([]);
        expect(await shape(chest)).toEqual([[PLUS1, CHAIN, 2, false]]);
      }
    });

    it('duas mudanças que se cruzam (cada uma para a pilha da outra) terminam as duas', async () => {
      for (let round = 0; round < 10; round++) {
        await admin().from('inventory_items').delete().in('container_id', [backpack, chest]);
        const there = await put(backpack, 1, CHAIN);
        const here = await put(chest, 1, CHAIN);
        const [a, b] = await Promise.all([move(there, chest, 1), move(here, backpack, 1)]);
        expect([a.error, b.error]).toEqual([null, null]);
        expect([await shape(backpack), await shape(chest)]).toEqual([
          [[PLUS1, CHAIN, 1, false]],
          [[PLUS1, CHAIN, 1, false]],
        ]);
      }
    });

    it('para o baú da mesa e de volta: a base vai junto, sem ficar equipada', async () => {
      const chain = await put(backpack, 1, CHAIN, true);
      await put(partyChest, 1, LEATHER);
      const there = await move(chain, partyChest, 1);
      expect(there.error).toBeNull();
      expect(await shape(partyChest)).toEqual([
        [PLUS1, CHAIN, 1, false],
        [PLUS1, LEATHER, 1, false],
      ]);
      const back = await move(there.data!.id, backpack, 1, partyId);
      expect(back.error).toBeNull();
      expect(await shape(backpack)).toEqual([[PLUS1, CHAIN, 1, false]]);
    });

    it('duplicar copia cada pilha com a base e o equipado', async () => {
      await put(backpack, 1, CHAIN, true);
      await put(backpack, 2, null);
      await put(chest, 1, LEATHER);
      const { data: copyId, error } = await player.client.rpc('duplicate_character', {
        p_character_id: arani,
        p_name: 'Arani (cópia)',
      });
      if (error) throw error;
      const copyBackpack = await containerOf(copyId, 'backpack');
      expect(await shape(copyBackpack)).toEqual([
        [PLUS1, CHAIN, 1, true],
        [PLUS1, null, 2, false],
      ]);
    });
  });

  describe('escolher a base (set_inventory_item_base)', () => {
    it('uma só: muda no lugar, mesma entrada, equipada como estava', async () => {
      const id = await put(backpack, 1, null, true);
      const { data, error } = await setBase(id, CHAIN);
      expect(error).toBeNull();
      expect(data).toMatchObject({ id, base_item_ref: CHAIN, quantity: 1, equipped: true });
    });

    it('de uma pilha de 3: uma vai, equipada; as outras ficam, sem equipar', async () => {
      const id = await put(backpack, 3, null, true);
      const { data } = await setBase(id, CHAIN);
      expect(data).toMatchObject({ base_item_ref: CHAIN, quantity: 1, equipped: true });
      expect(await shape(backpack)).toEqual([
        [PLUS1, CHAIN, 1, true],
        [PLUS1, null, 2, false],
      ]);
    });

    it('a pilha da base já existe: junta nela', async () => {
      const existing = await put(backpack, 2, CHAIN);
      const id = await put(backpack, 1, null, true);
      const { data } = await setBase(id, CHAIN);
      expect(data).toMatchObject({ id: existing, quantity: 3, equipped: true });
      expect(await shape(backpack)).toEqual([[PLUS1, CHAIN, 3, true]]);
    });

    it('a mesma chave de novo devolve a mesma entrada, mesmo quando a de origem sumiu', async () => {
      const existing = await put(backpack, 1, CHAIN);
      const id = await put(backpack, 1, null);
      const key = crypto.randomUUID();
      const first = await setBase(id, CHAIN, key);
      const again = await setBase(id, CHAIN, key);
      expect(first.data?.id).toBe(existing);
      expect(again.error).toBeNull();
      expect(again.data).toMatchObject({ id: existing, quantity: 2 });

      const split = await put(backpack, 3, null);
      const other = crypto.randomUUID();
      const once = await setBase(split, LEATHER, other);
      const twice = await setBase(split, LEATHER, other);
      expect(twice.data).toEqual(once.data);
      expect(await shape(backpack)).toEqual([
        [PLUS1, CHAIN, 2, false],
        [PLUS1, LEATHER, 1, false],
        [PLUS1, null, 2, false],
      ]);
    });

    it('com 500 entradas: uma só muda no lugar; separar de uma pilha falha sem mudar nada', async () => {
      const single = await put(backpack, 1, null);
      const stack = await put(backpack, 2, null, false, 'dnd5e:srd-5.1:item:2-armor');
      await fillTo(500);
      expect((await setBase(single, CHAIN)).error).toBeNull();
      const before = await shape(backpack);
      const { error } = await setBase(stack, CHAIN);
      expect(error?.message).toBe('item_limit');
      expect(await shape(backpack)).toEqual(before);
    });

    it('limpar a base volta a pilha sem base; outro dono não muda nada', async () => {
      const id = await put(backpack, 1, CHAIN);
      expect((await setBase(id, null)).data).toMatchObject({ id, base_item_ref: null });
      const theirs = await setBase(id, LEATHER, crypto.randomUUID(), gm);
      // A null row comes through the Data API as a row of nulls
      expect(theirs.error).toBeNull();
      expect(theirs.data?.id ?? null).toBeNull();
      const otherOwner = await setBase(id, LEATHER, crypto.randomUUID(), player, partyId);
      expect(otherOwner.data?.id ?? null).toBeNull();
      expect(await shape(backpack)).toEqual([[PLUS1, null, 1, false]]);
    });

    it('duas escolhas que se cruzam na mesma mochila terminam as duas, sem impasse', async () => {
      for (let round = 0; round < 10; round++) {
        await admin().from('inventory_items').delete().eq('container_id', backpack);
        // A to chain while the chain one goes to none: each wants the other's stack
        const none = await put(backpack, 1, null);
        const chain = await put(backpack, 1, CHAIN);
        const [a, b] = await Promise.all([setBase(none, CHAIN), setBase(chain, null)]);
        expect([a.error, b.error]).toEqual([null, null]);
        expect(await shape(backpack)).toEqual([
          [PLUS1, CHAIN, 1, false],
          [PLUS1, null, 1, false],
        ]);

        // Two tabs, chain to leather and leather to chain, on two stacks
        await admin().from('inventory_items').delete().eq('container_id', backpack);
        const mail = await put(backpack, 1, CHAIN);
        const hide = await put(backpack, 1, LEATHER);
        const [c, d] = await Promise.all([setBase(mail, LEATHER), setBase(hide, CHAIN)]);
        expect([c.error, d.error]).toEqual([null, null]);
        expect(await shape(backpack)).toEqual([
          [PLUS1, CHAIN, 1, false],
          [PLUS1, LEATHER, 1, false],
        ]);
      }
    });

    it('com 500 entradas, adicionar enquanto a base da pilha muda não cria a 501ª', async () => {
      const id = await put(backpack, 1, null);
      await fillTo(500);
      // The base change holds the row; the add would have merged into it
      const { result, finishedBeforeCommit } = await whileTransactionOpen(
        `SELECT public.set_inventory_item_base('${arani}', '${id}', '${CHAIN}', NULL)`,
        () =>
          player.client.rpc('add_inventory_item', {
            p_container_id: backpack,
            p_item_ref: PLUS1,
            p_quantity: 1,
          }),
      );
      expect(finishedBeforeCommit).toBe(false);
      expect(result.error?.message).toBe('item_limit');
      const { count } = await admin()
        .from('inventory_items')
        .select('id', { count: 'exact', head: true })
        .in('container_id', [backpack, chest]);
      expect(count).toBe(500);
      expect(await shape(backpack)).toEqual([[PLUS1, CHAIN, 1, false]]);
    });
  });
});

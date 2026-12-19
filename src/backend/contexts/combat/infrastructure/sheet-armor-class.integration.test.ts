import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';
import { sheetArmorClasses } from '@backend/contexts/combat';
import { createHomebrewContext } from '@backend/contexts/homebrew';
import { HomebrewItems } from '@backend/contexts/homebrew/dnd5e/dnd5e-homebrew-items';
import { SupabaseHomebrewEntryRepository } from '@backend/contexts/homebrew/infrastructure/supabase-homebrew-entry.repository';
import { getItemCatalog } from '@backend/contexts/items';
import { getSpellCatalog } from '@backend/contexts/spells';
import { Contexts } from '@backend/shared/providers/contexts';

import { SupabaseFactory } from '@lib/supabase';

import {
  addMember,
  addParticipant,
  bring,
  createCharacter,
  createEncounter,
  createNpc,
  createParty,
} from '../../../../../test/helpers/parties';
import { listenAsMember, untilNotified } from '../../../../../test/helpers/realtime';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';
import { GetEncounterUseCase } from '../application/get-encounter.use-case';
import { SupabaseCombatRepository } from './supabase-combat.repository';

type Session = Awaited<ReturnType<typeof createSignedInClient>>;

const srd = (id: string) => `dnd5e:srd-5.1:item:${id}`;

/** The app's own contexts, acting as `session` (RLS applies). */
const appOf = (session: Session) =>
  new Contexts({ get: (() => session.client) as ConstructorParameters<typeof Contexts>[0]['get'] });

const storedRow = async (id: string) => {
  const { data, error } = await SupabaseFactory.createAdmin()
    .from('characters')
    .select('system_data, revision, row_version')
    .eq('id', id)
    .single();
  if (error) throw error;
  return data;
};

// FICHA-12: the AC the GM and the player see in the combat is the sheet's, calculated from what is
// saved at that moment; a sheet from before it keeps the number it had, whatever it has equipped.
describe('CA da ficha no combate (Integration)', () => {
  let gm: Session;
  let player: Session;
  let partyId: string;

  beforeEach(async () => {
    gm = await createSignedInClient('gm');
    player = await createSignedInClient('player');
    partyId = await createParty(gm);
    await addMember(partyId, player.userId, 'active');
    await createEncounter(gm, partyId);
  });

  afterEach(async () => {
    await Promise.all([gm, player].map((s) => s.client.removeAllChannels()));
  });

  const toCombat = async (characterId: string) => {
    await bring(player, partyId, characterId);
    await addParticipant(gm, partyId, characterId, 'player');
  };
  /** The AC of the player's character, as the GM and as its owner see it. */
  const shown = async () => {
    const asGm = await appOf(gm).combat.get(partyId, gm.userId);
    const asOwner = await appOf(player).combat.get(partyId, player.userId);
    return [
      asGm?.role === 'gm' && asGm.rows.find((row) => row.side === 'player')?.ac,
      asOwner?.role === 'player' && asOwner.turns.find((turn) => turn.vitals)?.vitals?.ac,
    ];
  };
  const put = async (characterId: string, item: string, equipped = true, owner = player) => {
    const { character } = appOf(owner);
    const { containers } = await character.getInventory(characterId, owner.userId);
    const added = await character.addItem(characterId, owner.userId, {
      ref: item.includes(':') ? item : srd(item),
      containerId: containers.find(({ kind }) => kind === 'backpack')!.id,
      quantity: 1,
    });
    if (equipped) await character.setItemEquipped(characterId, owner.userId, added.id, true);
    return added.id;
  };
  const save = (id: string, updates: Parameters<Contexts['character']['update']>[0]['updates']) =>
    appOf(player).character.update({ id, ownerUsername: player.userId, updates });

  it.each([
    ['com CA', { class: 'fighter', ac: 17 }, 17],
    ['com a CA 10 de fábrica', { class: 'barbarian', edition: '2014', ac: 10 }, 10],
    ['2024, sem treino com escudo', { class: 'wizard', edition: '2024', ac: 14 }, 14],
    ['sem dado nenhum', {}, 10],
  ])(
    'ficha de antes (%s): a CA não muda ao ler, ao equipar nem ao salvar outra coisa',
    async (_, systemData, ac) => {
      const id = await createCharacter(player.userId, {
        attributes: { DEX: 18, CON: 18 },
        system_data: systemData,
      });
      await toCombat(id);
      expect(await shown()).toEqual([ac, ac]);

      await put(id, 'chain-mail');
      await put(id, 'shield');
      expect(await shown()).toEqual([ac, ac]);
      // Equipping on a manual sheet doesn't even touch its row
      expect(await storedRow(id)).toEqual({
        system_data: systemData,
        revision: 0,
        row_version: (await storedRow(id)).row_version,
      });

      await save(id, { name: 'Outro nome', attributes: { DEX: 8 }, level: 5 });
      expect(await shown()).toEqual([ac, ac]);
      const { system_data: after } = await storedRow(id);
      expect(after).toMatchObject({ ac });
      expect(after).not.toHaveProperty('acAutomatic');
    },
  );

  it('ficha nova: segue o equipamento e os atributos, para o mestre e para o dono', async () => {
    const { id } = await appOf(player).character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
    });
    await toCombat(id);
    expect(await shown()).toEqual([10, 10]);

    await save(id, { attributes: { DEX: 16 } });
    expect(await shown()).toEqual([13, 13]);

    const mail = await put(id, 'chain-mail');
    await put(id, 'shield');
    expect(await shown()).toEqual([18, 18]);

    // Two armors: no number, not the one from before
    const leather = await put(id, 'leather-armor');
    expect(await shown()).toEqual([null, null]);

    const { character } = appOf(player);
    await character.setItemEquipped(id, player.userId, mail, false);
    expect(await shown()).toEqual([16, 16]);
    await character.removeItem(id, player.userId, leather);
    expect(await shown()).toEqual([15, 15]);

    // Nothing of it was written on the sheet
    expect((await storedRow(id)).system_data).toMatchObject({ ac: 10, acAutomatic: true });
  });

  it('a classe e o nível valem na hora: bárbaro, e feiticeiro de 2024 no nível 3', async () => {
    const { id } = await appOf(player).character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
      edition: '2024',
      class: 'barbarian',
    });
    await toCombat(id);
    await save(id, { attributes: { DEX: 14, CON: 16, CHA: 18 } });
    expect(await shown()).toEqual([15, 15]);

    await save(id, { class: 'sorcerer', subclass: 'Draconic Sorcery', level: 2 });
    expect(await shown()).toEqual([12, 12]);
    await save(id, { level: 3 });
    expect(await shown()).toEqual([16, 16]);
  });

  it('o app de antes salvando só `ac` deixa a ficha manual, e o automático volta quando pedido', async () => {
    const { id } = await appOf(player).character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
    });
    await toCombat(id);
    await put(id, 'chain-mail');

    await save(id, { ac: 19 });
    expect(await shown()).toEqual([19, 19]);
    expect((await storedRow(id)).system_data).not.toHaveProperty('acAutomatic');

    await save(id, { acAutomatic: true });
    expect(await shown()).toEqual([16, 16]);
    expect((await storedRow(id)).system_data).toMatchObject({ ac: 19, acAutomatic: true });
  });

  it('a cópia da ficha segue automática, com o equipamento dela', async () => {
    const { character } = appOf(player);
    const { id } = await character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
    });
    await put(id, 'chain-mail');
    const { id: copy } = await character.duplicate(id, 'Arani (cópia)');
    await toCombat(copy);
    expect(await shown()).toEqual([16, 16]);
  });

  it('o NPC do mestre: o novo calcula, o de antes fica como estava, e o jogador não vê nenhum', async () => {
    const { id } = await appOf(gm).character.create({
      id: crypto.randomUUID(),
      name: 'Capitã',
      ownerUsername: gm.userId,
      kind: 'npc',
    });
    await addParticipant(gm, partyId, id, 'enemy', 'Capitã');
    await addParticipant(gm, partyId, await createNpc(gm.userId), 'enemy', 'Goblin');
    const npcs = async () => {
      const view = await appOf(gm).combat.get(partyId, gm.userId);
      return view?.role === 'gm' && view.rows.map((row) => [row.name, row.ac]);
    };
    expect(await npcs()).toEqual([
      ['Capitã', 10],
      ['Goblin', 10],
    ]);
    await appOf(gm).character.update({ id, ownerUsername: gm.userId, updates: { ac: 18 } });
    expect(await npcs()).toContainEqual(['Capitã', 18]);

    expect(JSON.stringify(await appOf(player).combat.get(partyId, player.userId))).not.toContain(
      '"ac"',
    );
  });

  it('equipar avisa o combate sem mexer na revisão da ficha', async () => {
    const { id } = await appOf(player).character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
    });
    await toCombat(id);
    const mail = await put(id, 'chain-mail', false);
    const before = await storedRow(id);
    const asGm = await listenAsMember(gm.client, partyId);

    let equipped = false;
    const heard = await untilNotified(asGm.messages, async () => {
      equipped = !equipped;
      await appOf(player).character.setItemEquipped(id, player.userId, mail, equipped);
    });
    expect(heard).toBeGreaterThan(0);

    const after = await storedRow(id);
    expect(after.revision).toBe(before.revision);
    expect(after.system_data).toEqual(before.system_data);
  });

  it('armadura +1 sem a armadura escolhida: sem número; feita de cota de malha: 17 (AC-M)', async () => {
    const { id } = await appOf(player).character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
    });
    await save(id, { attributes: { DEX: 10 } });
    await toCombat(id);
    const plus1 = await put(id, '1-armor');
    expect(await shown()).toEqual([null, null]);

    await appOf(player).character.setItemArmorBase(id, player.userId, plus1, {
      base: srd('chain-mail'),
      key: crypto.randomUUID(),
    });
    // Chain Mail 16 and the armor's own +1 (5.1 pp. 63 and 208)
    expect(await shown()).toEqual([17, 17]);
  });

  it('duas +1 do mesmo item, de cota (vestida) e de couro, no mesmo lugar: 17, nunca a outra (F1)', async () => {
    const { id } = await appOf(player).character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
    });
    await save(id, { attributes: { DEX: 10 } });
    await toCombat(id);
    const { character } = appOf(player);
    const { containers } = await character.getInventory(id, player.userId);
    const backpack = containers.find(({ kind }) => kind === 'backpack')!.id;
    for (const [base, equipped] of [
      [srd('leather-armor'), false],
      [srd('chain-mail'), true],
    ] as const) {
      await character.addItem(id, player.userId, {
        ref: srd('1-armor'),
        containerId: backpack,
        quantity: 1,
        equipped,
        base,
      });
    }
    // Chain Mail 16 + 1; the leather one (11 + 1) is in the backpack, not worn
    expect(await shown()).toEqual([17, 17]);
  });

  describe('armadura homebrew (A5)', () => {
    const MAIL = {
      name: 'Star mail',
      edition: '2014',
      category: 'armor',
      armor: { type: 'medium', ac: 14, magicBonus: 1 },
    } as const;

    /** A new sheet (DEX 16) in the combat, wearing the player's own homebrew `input`. */
    const wearing = async (input: object) => {
      const app = appOf(player);
      const { id } = await app.character.create({
        id: crypto.randomUUID(),
        name: 'Arani',
        ownerUsername: player.userId,
      });
      await save(id, { attributes: { DEX: 16 } });
      await toCombat(id);
      const made = await app.homebrew.items.create(player.userId, input);
      const { containers } = await app.character.getInventory(id, player.userId);
      const added = await app.character.addItem(id, player.userId, {
        ref: made.key,
        containerId: containers.find(({ kind }) => kind === 'backpack')!.id,
        quantity: 1,
      });
      await app.character.setItemEquipped(id, player.userId, added.id, true);
      return { id, made };
    };

    it('o mestre e o dono veem a mesma CA, pelo mesmo cálculo do SRD', async () => {
      await wearing(MAIL);
      // 14 + DEX at most 2 + the magic 1
      expect(await shown()).toEqual([17, 17]);
    });

    it('editar a armadura avisa o combate aberto, e a próxima leitura já tem o número novo', async () => {
      const { made } = await wearing(MAIL);
      const asGm = await listenAsMember(gm.client, partyId);
      const heard = await untilNotified(asGm.messages, async () => {
        const app = appOf(player);
        await app.homebrew.items.update(player.userId, made.id, {
          ...MAIL,
          armor: { type: 'heavy', ac: 18 },
        });
        await app.character.announceItemChange(made.key);
      });
      expect(heard).toBeGreaterThan(0);
      expect(await shown()).toEqual([18, 18]);
    });

    it('estragada pela Data API: sem número no combate, nunca a CA sem ela', async () => {
      const { made } = await wearing(MAIL);
      const { error } = await SupabaseFactory.createAdmin()
        .from('homebrew_entries')
        .update({
          data: { edition: '2014', category: 'armor', armor: { type: 'medium', ac: 'x' } },
        })
        .eq('id', made.id);
      if (error) throw error;
      expect(await shown()).toEqual([null, null]);
    });

    it('a armadura de outra pessoa gravada na mochila não é lida: o combate não a soma', async () => {
      const { id } = await wearing(MAIL);
      const theirs = await appOf(gm).homebrew.items.create(gm.userId, {
        ...MAIL,
        name: 'GM plate',
        armor: { type: 'heavy', ac: 30 },
      });
      // Written straight through the Data API, as only a script could
      const { data: bag } = await player.client
        .from('containers')
        .select('id')
        .eq('character_id', id)
        .eq('kind', 'backpack')
        .single()
        .throwOnError();
      await player.client
        .from('inventory_items')
        .insert({ container_id: bag!.id, item_ref: theirs.key, quantity: 1, equipped: true })
        .throwOnError();
      // Equipped, and unreadable for this sheet: it could be an armor, so no number
      expect(await shown()).toEqual([null, null]);
      const asGm = await appOf(gm).combat.get(partyId, gm.userId);
      expect(JSON.stringify(asGm)).not.toContain('GM plate');
    });
  });

  it('equipar enquanto uma CA digitada é salva: as duas coisas ficam, e a manual vale', async () => {
    const { id } = await appOf(player).character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
    });
    await toCombat(id);
    const mail = await put(id, 'chain-mail', false);
    const { character } = appOf(player);

    // Automatic sheet: the equipment touches its row while the save is on its way
    await Promise.all([
      save(id, { ac: 19, name: 'Arani II' }),
      character.setItemEquipped(id, player.userId, mail, true),
    ]);
    expect((await storedRow(id)).system_data).toMatchObject({ ac: 19 });
    expect((await storedRow(id)).system_data).not.toHaveProperty('acAutomatic');
    expect(await shown()).toEqual([19, 19]);

    // Back to automatic, then several saves and equipment changes at once: nothing is lost
    await save(id, { acAutomatic: true });
    await Promise.all([
      save(id, { hpCurrent: 5 }),
      character.setItemEquipped(id, player.userId, mail, false),
      save(id, { speed: 12 }),
    ]);
    const after = await storedRow(id);
    expect(after.system_data).toMatchObject({ ac: 19, acAutomatic: true, speed: 12 });
    expect(await shown()).toEqual([10, 10]);
  });

  it('o mestre não muda a ficha do jogador, nem de automática para manual', async () => {
    const { id } = await appOf(player).character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
    });
    await toCombat(id);
    await expect(
      appOf(gm).character.update({
        id,
        ownerUsername: gm.userId,
        updates: { ac: 30, acAutomatic: false },
      }),
    ).rejects.toThrow();
    expect((await storedRow(id)).system_data).toMatchObject({ ac: 10, acAutomatic: true });
  });

  it('o jogador só calcula a CA das próprias fichas, mesmo com a de outro automática no combate', async () => {
    const colleague = await createSignedInClient('colleague');
    await addMember(partyId, colleague.userId, 'active');
    const newSheet = async (owner: Session, name: string) => {
      const { id } = await appOf(owner).character.create({
        id: crypto.randomUUID(),
        name,
        ownerUsername: owner.userId,
      });
      await put(id, 'chain-mail', true, owner);
      await bring(owner, partyId, id);
      await addParticipant(gm, partyId, id, 'player');
      return id;
    };
    const mine = await newSheet(player, 'Arani');
    const theirs = await newSheet(colleague, 'Bruna');

    /** The encounter as `session` reads it, with the sheets each AC calculation got. */
    const read = async (session: Session) => {
      const { itemLookup } = createHomebrewContext(
        session.client,
        getItemCatalog(),
        getSpellCatalog(),
      );
      const real = sheetArmorClasses(session.client, {
        classes: getClassCatalog(),
        items: itemLookup,
      });
      const calculated: string[][] = [];
      const repository = new SupabaseCombatRepository(session.client, (rows) => {
        calculated.push(rows.map(({ id }) => id));
        return real(rows);
      });
      const view = await new GetEncounterUseCase(repository).execute(partyId, session.userId);
      return { view, calculated };
    };

    const asPlayer = await read(player);
    expect(asPlayer.calculated).toEqual([[mine]]);
    expect(
      asPlayer.view?.role === 'player' && asPlayer.view.turns.map((turn) => turn.vitals?.ac),
    ).toEqual([16, undefined]);

    // The GM sees both rows, so both are calculated
    const asGm = await read(gm);
    expect(asGm.calculated.map((ids) => [...ids].sort())).toEqual([[mine, theirs].sort()]);
    expect(asGm.view?.role === 'gm' && asGm.view.rows.map((row) => row.ac)).toEqual([16, 16]);
    await colleague.client.removeAllChannels();
  });

  it('item homebrew equipado pelo jogador: o mestre lê e vê a mesma CA; sem o item, ninguém vê número', async () => {
    const { id } = await appOf(player).character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
    });
    await toCombat(id);
    const blade = await new HomebrewItems(
      new SupabaseHomebrewEntryRepository(player.client),
    ).create(player.userId, {
      name: 'Moonblade',
      edition: '2024',
      category: 'weapon',
      weapon: {
        weaponCategory: 'martial',
        damage: { dice: '1d8', type: 'radiant' },
        properties: ['F'],
      },
    });
    await put(id, blade.key);
    await put(id, 'chain-mail');
    // The GM reads the homebrew through the sheet (RLS): a weapon doesn't change the AC
    expect(await shown()).toEqual([16, 16]);

    // An equipped item nobody can read anymore: no number at all, not 16 without it
    const { error } = await SupabaseFactory.createAdmin()
      .from('homebrew_entries')
      .delete()
      .eq('id', blade.id);
    if (error) throw error;
    expect(await shown()).toEqual([null, null]);
  });

  it('só o dono mexe no inventário da ficha: o mestre não equipa nem tira nada dela', async () => {
    const { id } = await appOf(player).character.create({
      id: crypto.randomUUID(),
      name: 'Arani',
      ownerUsername: player.userId,
    });
    await toCombat(id);
    const mail = await put(id, 'chain-mail');

    await expect(appOf(gm).character.setItemEquipped(id, gm.userId, mail, false)).rejects.toThrow();
    await expect(appOf(gm).character.removeItem(id, gm.userId, mail)).rejects.toThrow();
    // Nor straight to the database (RLS): no row changes, so there is nothing to announce
    const { data: changed } = await gm.client
      .from('inventory_items')
      .update({ equipped: false })
      .eq('id', mail)
      .select('id');
    expect(changed).toEqual([]);
    const { data: removed } = await gm.client
      .from('inventory_items')
      .delete()
      .eq('id', mail)
      .select('id');
    expect(removed).toEqual([]);
    expect(await shown()).toEqual([16, 16]);
  });
});

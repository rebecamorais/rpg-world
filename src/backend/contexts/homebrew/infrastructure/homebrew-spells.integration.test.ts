import { beforeEach, describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import {
  addMember,
  bring,
  createCharacter,
  createParty,
} from '../../../../../test/helpers/parties';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';
import { listCharacterSpells } from '../../characters/application/spells/get-character-spells.use-case';
import { ToggleCharacterSpellUseCase } from '../../characters/application/spells/toggle-character-spell.use-case';
import { SupabaseCharacterSpellRepository } from '../../characters/infrastructure/repositories/supabase-character-spell.repository';
import { SupabaseCharacterRepository } from '../../characters/infrastructure/repositories/supabase-character.repository';
import { getSpellCatalog } from '../../spells';
import { HomebrewItems } from '../dnd5e/dnd5e-homebrew-items';
import { HomebrewSpells, SpellsWithHomebrew } from '../dnd5e/dnd5e-homebrew-spells';
import { SupabaseHomebrewEntryRepository } from './supabase-homebrew-entry.repository';

type Session = Awaited<ReturnType<typeof createSignedInClient>>;

const admin = () => SupabaseFactory.createAdmin();

const BOLT = {
  name: 'Moonlit Bolt',
  edition: '2024',
  level: 1,
  school: 'evocation',
  classes: ['wizard'],
  components: ['V', 'S'],
  castingTime: 'action',
  castingValue: 1,
  rangeUnit: 'feet',
  rangeValue: 120,
  durationUnit: 'instantaneous',
  concentration: false,
  ritual: false,
  damageType: 'radiant',
  description: 'A bolt of moonlight. A hit target is {@condition blinded} until your next turn.',
} as const;

const spellsOf = (session: Session) =>
  new HomebrewSpells(new SupabaseHomebrewEntryRepository(session.client));
const lookupOf = (session: Session) => new SpellsWithHomebrew(getSpellCatalog(), spellsOf(session));
const toggleOf = (session: Session) =>
  new ToggleCharacterSpellUseCase(
    new SupabaseCharacterRepository(session.client),
    new SupabaseCharacterSpellRepository(session.client),
    lookupOf(session),
  );
/** The spellbook as `session` reads it, the way the owner's and the GM's sheet routes do. */
const spellbook = (session: Session, characterId: string) =>
  listCharacterSpells(
    new SupabaseCharacterSpellRepository(session.client),
    lookupOf(session),
    characterId,
  );

describe('Magias homebrew (Integration)', () => {
  let player: Session;
  let characterId: string;
  let bolt: { id: string; homebrew?: { updatedAt: string } };
  let boltKey: string;

  beforeEach(async () => {
    player = await createSignedInClient('hbs-player');
    characterId = await createCharacter(player.userId, { name: 'Lyra' });
    bolt = await spellsOf(player).create(player.userId, BOLT);
    boltKey = bolt.id;
  });

  it('uma ficha com mais referências do que cabem numa chamada não perde as magias homebrew (#420)', async () => {
    // Spells of the owner's that are gone, or written straight through the Data API: the refs stay
    const others = Array.from(
      { length: 600 },
      (_, i) => `dnd5e:homebrew:spell:00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    );
    const { error } = await player.client
      .from('character_spells')
      .insert([...others, boltKey].map((spell_ref) => ({ character_id: characterId, spell_ref })));
    expect(error).toBeNull();

    expect(await spellbook(player, characterId)).toMatchObject([{ id: boltKey }]);
    const found = await spellsOf(player).findByKeys([...others, boltKey]);
    expect(found.map((spell) => spell.id)).toEqual([boltKey]);
  });

  it('cria, acha, edita e a chave não muda', async () => {
    expect(boltKey).toMatch(/^dnd5e:homebrew:spell:[0-9a-f-]{36}$/);
    const [listed] = await spellsOf(player).list(player.userId);
    expect(listed).toMatchObject({
      id: boltKey,
      name: 'Moonlit Bolt',
      level: 1,
      classes: ['wizard'],
    });
    expect(listed.conditions).toEqual(['dnd5e:srd-5.2:condition:blinded']);

    const entryId = boltKey.split(':')[3];
    const edited = await spellsOf(player).update(player.userId, entryId, {
      ...BOLT,
      name: 'Sunlit Bolt',
      updatedAt: bolt.homebrew!.updatedAt,
    });
    expect(edited).toMatchObject({ id: boltKey, name: 'Sunlit Bolt' });
  });

  it('a mecânica salva (R401) sobrevive à edição de um formulário que não a conhece', async () => {
    const entryId = boltKey.split(':')[3];
    const mechanics = {
      attack: 'ranged',
      effects: [
        {
          kind: 'damage',
          damageType: 'radiant',
          formula: '2d6',
          scaling: { by: 'slot', every: 1, add: '1d6' },
        },
      ],
    };
    const savedData = async () => {
      const { data } = await player.client
        .from('homebrew_entries')
        .select('data')
        .eq('id', entryId)
        .single();
      return data?.data;
    };
    expect(await savedData()).not.toHaveProperty('mechanics');
    await spellsOf(player).update(player.userId, entryId, { ...BOLT, mechanics });
    const { homebrew } = await spellsOf(player).update(player.userId, entryId, BOLT);
    expect(await savedData()).toMatchObject({ mechanics });
    expect(homebrew).not.toHaveProperty('invalid');
  });

  it('a ficha aprende, prepara e esquece a magia, como uma do SRD', async () => {
    const toggle = toggleOf(player);
    const learned = await toggle.execute(characterId, player.userId, boltKey, 'learn');
    expect(learned).toMatchObject({ id: boltKey, name: 'Moonlit Bolt', isPrepared: false });
    await toggle.execute(characterId, player.userId, 'dnd5e:srd-5.2:spell:fire-bolt', 'learn');
    await toggle.execute(characterId, player.userId, boltKey, 'prepare');

    const book = await spellbook(player, characterId);
    expect(book.map((s) => [s.id, s.isPrepared])).toEqual(
      expect.arrayContaining([
        [boltKey, true],
        ['dnd5e:srd-5.2:spell:fire-bolt', false],
      ]),
    );

    await toggle.execute(characterId, player.userId, boltKey, 'forget');
    expect((await spellbook(player, characterId)).map((s) => s.id)).toEqual([
      'dnd5e:srd-5.2:spell:fire-bolt',
    ]);
  });

  it('arquivada: continua na ficha que a tem, não é aprendida de novo nem editada', async () => {
    const entryId = boltKey.split(':')[3];
    await toggleOf(player).execute(characterId, player.userId, boltKey, 'learn');
    await spellsOf(player).archive(player.userId, entryId);

    const [kept] = await spellbook(player, characterId);
    expect(kept).toMatchObject({ id: boltKey, homebrew: { archived: true } });
    expect(await spellsOf(player).list(player.userId)).toEqual([]);

    const other = await createCharacter(player.userId, { name: 'Other' });
    await expect(
      toggleOf(player).execute(other, player.userId, boltKey, 'learn'),
    ).rejects.toMatchObject({ code: 'character_error_spell_not_found' });
    await expect(spellsOf(player).update(player.userId, entryId, BOLT)).rejects.toMatchObject({
      code: 'homebrew_error_not_found',
    });
  });

  it('o formulário de item não sobrescreve uma magia, nem arquiva', async () => {
    const entryId = boltKey.split(':')[3];
    const items = new HomebrewItems(new SupabaseHomebrewEntryRepository(player.client));
    const gear = { name: 'Rope', edition: '2024', category: 'gear' } as const;
    await expect(items.update(player.userId, entryId, gear)).rejects.toMatchObject({
      code: 'homebrew_error_not_found',
    });
    await expect(items.archive(player.userId, entryId)).rejects.toMatchObject({
      code: 'homebrew_error_not_found',
    });
    const [still] = await spellsOf(player).list(player.userId);
    expect(still).toMatchObject({ id: boltKey, name: 'Moonlit Bolt', level: 1 });
  });

  it('outra pessoa não acha, não aprende e não edita a magia', async () => {
    const stranger = await createSignedInClient('hbs-stranger');
    const own = await createCharacter(stranger.userId, { name: 'Ladra' });
    expect(await spellsOf(stranger).findByKeys([boltKey])).toEqual([]);
    await expect(
      toggleOf(stranger).execute(own, stranger.userId, boltKey, 'learn'),
    ).rejects.toMatchObject({ code: 'character_error_spell_not_found' });
    await expect(
      spellsOf(stranger).update(stranger.userId, boltKey.split(':')[3], BOLT),
    ).rejects.toMatchObject({ code: 'homebrew_error_not_found' });
  });
});

// Whoever may read a sheet reads the homebrew spells it has, and nothing else of the owner's library
describe('Magia homebrew na ficha de outra pessoa (Integration)', () => {
  let gm: Session;
  let player: Session;
  let colleague: Session;
  let partyId: string;
  let characterId: string;
  let known: string;
  let secret: string;

  beforeEach(async () => {
    gm = await createSignedInClient('hbs-gm');
    player = await createSignedInClient('hbs-player');
    colleague = await createSignedInClient('hbs-colleague');
    partyId = await createParty(gm);
    await addMember(partyId, player.userId, 'active');
    await addMember(partyId, colleague.userId, 'active');
    characterId = await createCharacter(player.userId, { name: 'Lyra' });
    await bring(player, partyId, characterId);

    known = (await spellsOf(player).create(player.userId, BOLT)).id;
    secret = (await spellsOf(player).create(player.userId, { ...BOLT, name: 'Secret Bolt' })).id;
    await toggleOf(player).execute(characterId, player.userId, known, 'learn');
  });

  it('o mestre lê a magia que a ficha conhece, e só ela', async () => {
    const book = await spellbook(gm, characterId);
    expect(book).toEqual([expect.objectContaining({ id: known, name: 'Moonlit Bolt' })]);
    expect(await lookupOf(gm).onCharacter(characterId).findByKeys([secret])).toEqual([]);
    expect(await spellsOf(gm).findByKeys([known, secret])).toEqual([]);
    const { data } = await gm.client.from('homebrew_entries').select('id');
    expect(data).toEqual([]);
  });

  it('colega de mesa e quem não está na mesa não leem', async () => {
    const stranger = await createSignedInClient('hbs-stranger');
    expect(await lookupOf(colleague).onCharacter(characterId).findByKeys([known])).toEqual([]);
    expect(await lookupOf(stranger).onCharacter(characterId).findByKeys([known])).toEqual([]);
  });

  it('a ficha que sai da mesa deixa de abrir a magia para o mestre', async () => {
    const { error } = await admin()
      .from('party_characters')
      .delete()
      .eq('party_id', partyId)
      .eq('character_id', characterId);
    if (error) throw error;
    expect(await lookupOf(gm).onCharacter(characterId).findByKeys([known])).toEqual([]);
  });

  it('mecânica estragada pela Data API: nem o dono nem o mestre recebem uma parte como se fosse ela', async () => {
    const line = { kind: 'damage', damageType: 'cold', formula: '2d8' };
    const { error } = await player.client
      .from('homebrew_entries')
      .update({
        data: {
          ...BOLT,
          mechanics: { attack: 'ranged', effects: [line, { ...line, formula: '4d6-1' }] },
        } as never,
      })
      .eq('id', known.split(':')[3]);
    expect(error).toBeNull();
    const reads = [
      await spellbook(player, characterId),
      await spellbook(gm, characterId),
      await spellsOf(player).findByKeys([known]),
      await spellsOf(player).list(player.userId),
    ];
    for (const [spell] of reads) {
      expect(spell).toMatchObject({ id: known, homebrew: { invalid: true, mechanicsLost: true } });
      expect(spell).not.toHaveProperty('mechanics');
    }
  });

  it('dado estragado pela Data API não derruba o grimório do dono nem o do mestre', async () => {
    // RLS lets the owner write `data` directly, skipping the app's schema
    const { error } = await player.client
      .from('homebrew_entries')
      .update({ data: { description: { x: 1 }, level: 99, school: 42 } })
      .eq('id', known.split(':')[3]);
    expect(error).toBeNull();
    for (const reader of [player, gm]) {
      const [spell] = await spellbook(reader, characterId);
      expect(spell).toMatchObject({ id: known, level: 0, description: '' });
    }
  });

  it('o mestre continua lendo a magia arquivada que a ficha conhece', async () => {
    await spellsOf(player).archive(player.userId, known.split(':')[3]);
    const [spell] = await spellbook(gm, characterId);
    expect(spell).toMatchObject({ id: known, homebrew: { archived: true } });
  });

  it('a chave de outra pessoa gravada no próprio grimório não abre a magia dela', async () => {
    // The Data API lets an owner write any ref in their own spellbook: it must not unlock anything
    const thief = await createSignedInClient('hbs-thief');
    const own = await createCharacter(thief.userId, { name: 'Ladra' });
    const { error } = await thief.client
      .from('character_spells')
      .insert({ character_id: own, spell_ref: secret });
    expect(error).toBeNull();
    expect(await spellbook(thief, own)).toEqual([]);
    expect(await lookupOf(thief).onCharacter(own).findByKeys([secret])).toEqual([]);
  });

  it('o item homebrew e a magia homebrew não se confundem na ficha', async () => {
    // A spell id written as an item ref in the backpack doesn't resolve as a spell, nor vice versa
    const { data: container } = await player.client
      .from('containers')
      .select('id')
      .eq('character_id', characterId)
      .eq('kind', 'backpack')
      .single();
    const asItem = `dnd5e:homebrew:item:${secret.split(':')[3]}`;
    const { error } = await player.client
      .from('inventory_items')
      .insert({ container_id: container!.id, item_ref: asItem, quantity: 1 });
    expect(error).toBeNull();
    expect(await lookupOf(gm).onCharacter(characterId).findByKeys([secret])).toEqual([]);
    const items = new HomebrewItems(new SupabaseHomebrewEntryRepository(gm.client));
    expect(await items.findOnCharacter(characterId, [asItem])).toEqual([]);
  });
});

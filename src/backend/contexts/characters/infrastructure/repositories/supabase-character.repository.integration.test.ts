import { beforeEach, describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import { createSignedInClient } from '../../../../../../test/helpers/signed-in-client';
import { UpdateCharacterUseCase } from '../../application/update-character/update-character.use-case';
import { CharacterErrorCodes } from '../../domain/CharacterError';
import { SupabaseCharacterRepository } from './supabase-character.repository';

/*
 * Round trip of a stored sheet (#304): insert the raw row as an older version of the app left it,
 * load it through the repository, save it back untouched and read the raw row again. The rule is
 * that nothing a person saved is lost or reinterpreted, so the whole `system_data` is compared.
 *
 * Where today's mapper does change something, the change is asserted as it is (characterization)
 * with a `Finding:` comment: a fix has to flip that line on purpose. `Decision:` marks a change
 * that is the documented contract.
 */

const REMOVED = Symbol('removed');
type Changes = Record<string, unknown>;

const COLUMNS = [
  'name',
  'system',
  'kind',
  'level',
  'hp_current',
  'hp_max',
  'attributes',
  'theme_color',
  'avatar_url',
  'sheet_background_url',
] as const;

const ATTRIBUTES = { STR: 10, DEX: 14, CON: 12, INT: 13, WIS: 15, CHA: 8 };

interface SheetFixture {
  name: string;
  columns?: Changes;
  systemData: Record<string, unknown>;
}

/** `before` with `changes` applied: a value replaces the key, `REMOVED` takes it out. */
function withChanges(before: Record<string, unknown>, changes: Changes = {}) {
  const expected = { ...before };
  for (const [key, value] of Object.entries(changes)) {
    if (value === REMOVED) delete expected[key];
    else expected[key] = value;
  }
  return expected;
}

/* Sheets as each version of the app saved them. Names and texts are made up. */

// Before the hit dice kept what was spent (#217, 2026-11-15): `{ total, current }`, the six saving
// throws always saved, no edition, resources or proficiencies.
const BEFORE_HIT_DICE: SheetFixture = {
  name: 'Era 1 - Aldren',
  columns: { level: 5, hp_current: 31, hp_max: 44 },
  systemData: {
    class: 'fighter',
    race: 'human',
    ac: 16,
    speed: 30,
    initiative: 2,
    passivePerception: 11,
    hpTemp: 3,
    skills: {
      ATHLETICS: { isProficient: true },
      PERCEPTION: { isProficient: true, expertise: false },
    },
    savingThrowProficiencies: {
      STR: true,
      DEX: false,
      CON: true,
      INT: false,
      WIS: false,
      CHA: false,
    },
    subclass: 'champion',
    background: 'soldier',
    alignment: 'LN',
    xp: 6500,
    hitDice: { total: '5d10', current: 3 },
    deathSaves: { successes: 1, failures: 2 },
  },
};

// Hit dice as die and spent, class resources and the edition (#217, 2026-11-15); the six saving
// throws still all saved.
const HIT_DICE_AND_RESOURCES: SheetFixture = {
  name: 'Era 2 - Brisa',
  columns: { level: 3, hp_current: 30, hp_max: 32 },
  systemData: {
    class: 'barbarian',
    race: 'half-orc',
    ac: 14,
    speed: 30,
    initiative: 1,
    passivePerception: 10,
    hpTemp: 0,
    skills: { INTIMIDATION: { isProficient: true } },
    savingThrowProficiencies: {
      STR: true,
      DEX: false,
      CON: true,
      INT: false,
      WIS: false,
      CHA: false,
    },
    hitDice: { die: 'd12', spent: 1 },
    deathSaves: { successes: 0, failures: 0 },
    edition: '2014',
    resources: {
      'class:barbarian:rage': { used: 1, hidden: false },
      'custom:0193a1b2-0000-7000-8000-000000000099': {
        used: 1,
        custom: {
          name: 'Amuleto de teste',
          max: 2,
          recovery: [{ rest: 'long', amount: 'all' }],
          color: '#ef4444',
          description: 'Texto inventado.',
          source: 'item',
        },
      },
    },
  },
};

// Saving throws only where set by hand (#239) and proficiencies with their origin (#244),
// 2026-11-15/16; a spellcaster with slots.
const EXPLICIT_SAVES_AND_PROFICIENCIES: SheetFixture = {
  name: 'Era 3 - Corvina',
  columns: { level: 4, hp_current: 20, hp_max: 27 },
  systemData: {
    class: 'cleric',
    race: 'dwarf',
    ac: 18,
    speed: 7.5,
    initiative: 0,
    passivePerception: 14,
    hpTemp: 0,
    skills: { INSIGHT: { isProficient: true }, RELIGION: { isProficient: true, expertise: true } },
    savingThrowProficiencies: { WIS: true, CHA: false },
    proficiencies: {
      armor: { off: ['heavy'] },
      languages: { added: ['elvish'], own: ['Língua inventada'] },
    },
    hitDice: { die: 'd8', spent: 0 },
    edition: '2014',
    spellcastingSystem: 'slots',
    spellcastingAbility: 'WIS',
    spellSaveDc: 13,
    spellAttackBonus: 5,
    spellSlots: { '1': { max: 4, used: 2 }, '2': { max: 3, used: 0 } },
  },
};

// Edition 2024, class choices and dismissed choices (#243/#246, 2026-11-16 on); spell points.
const CLASS_CHOICES_2024: SheetFixture = {
  name: 'Era 4 - Dalva',
  columns: { level: 2, hp_current: 15, hp_max: 15, theme_color: '#123abc', kind: 'npc' },
  systemData: {
    class: 'bard',
    race: 'elf',
    ac: 13,
    speed: 9,
    initiative: 3,
    passivePerception: 12,
    hpTemp: 0,
    skills: {},
    savingThrowProficiencies: {},
    hitDice: { spent: 0 },
    edition: '2024',
    classChoices: { '2024/bard/skills': ['ACROBATICS', 'DECEPTION', 'PERFORMANCE'] },
    dismissedChoices: ['2024/bard/tools'],
    resources: { 'class:bard:bardic-inspiration': { used: 2, overrides: { max: 4 } } },
    spellcastingSystem: 'points',
    spellcastingAbility: 'CHA',
    spellPoints: { max: 10, current: 4 },
    subclass: null,
    xp: 0,
  },
};

// Saved actions, hidden generated actions and the sheet's options (#365, 2026-12-08).
const ACTIONS_AND_SETTINGS: SheetFixture = {
  name: 'Era 5 - Elara',
  columns: { level: 5, hp_current: 30, hp_max: 38 },
  systemData: {
    ...CLASS_CHOICES_2024.systemData,
    actions: [
      {
        id: '0b8f6a52-3c1d-4e7a-8d2b-5a9c7e1f4b30',
        name: 'Adaga envenenada',
        itemRef: 'dnd5e:srd-5.2:item:dagger',
        replaces: 'gen:dnd5e:srd-5.2:item:dagger:melee',
        attack: { v: 1, formula: '1d20 + PROF + DEX' },
        damage: [{ v: 1, formula: '1d4 + DEX + 1d6', type: 'piercing' }],
      },
      {
        id: '2d0b8c74-5e3f-4a9c-8f4d-7c1e9a3b6d52',
        name: 'Ataque desarmado',
        attack: { v: 1, formula: '1d20 + PROF + STR', ability: 'STR' },
        damage: [{ v: 1, formula: '1 + STR', type: 'bludgeoning', versatile: false }],
      },
    ],
    hiddenActions: ['gen:dnd5e:srd-5.2:item:dagger:thrown'],
    settings: { halfProficiency: { 'jack-of-all-trades': false } },
  },
};

// A sheet with nothing in `system_data`, as a seed or an old path leaves it.
const EMPTY_SYSTEM_DATA: SheetFixture = { name: 'Vazia - Elo', systemData: {} };

describe('ida e volta da ficha pelo repositório (Integration)', () => {
  let ownerId: string;
  let repo: SupabaseCharacterRepository;
  const admin = () => SupabaseFactory.createAdmin();

  beforeEach(async () => {
    const owner = await createSignedInClient('owner');
    ownerId = owner.userId;
    repo = new SupabaseCharacterRepository(owner.client);
  });

  async function insert(fixture: SheetFixture) {
    const id = crypto.randomUUID();
    const { error } = await admin()
      .from('characters')
      .insert({
        id,
        owner_id: ownerId,
        name: fixture.name,
        system: 'dnd_5e',
        level: 1,
        hp_current: 8,
        hp_max: 10,
        attributes: ATTRIBUTES,
        theme_color: '#6d28d9',
        ...fixture.columns,
        system_data: fixture.systemData,
      } as never);
    expect(error).toBeNull();
    return id;
  }

  async function rawRow(id: string) {
    const { data, error } = await admin().from('characters').select('*').eq('id', id).single();
    expect(error).toBeNull();
    return data as unknown as Record<string, unknown> & { system_data: Record<string, unknown> };
  }

  const columnsOf = (row: Record<string, unknown>) =>
    Object.fromEntries(COLUMNS.map((column) => [column, row[column]]));

  /** Inserts the sheet, loads it, saves it back untouched and returns the raw row before and after. */
  async function roundTrip(fixture: SheetFixture) {
    const id = await insert(fixture);
    const before = await rawRow(id);
    const loaded = await repo.findById(id);
    expect(loaded).not.toBeNull();
    await repo.save(loaded!);
    return { before, after: await rawRow(id) };
  }

  async function expectRoundTrip(
    fixture: SheetFixture,
    systemDataChanges?: Changes,
    columnChanges?: Changes,
  ) {
    const { before, after } = await roundTrip(fixture);
    expect(after.system_data).toEqual(withChanges(before.system_data, systemDataChanges));
    expect(columnsOf(after)).toEqual(withChanges(columnsOf(before), columnChanges));
  }

  describe('fichas de cada época do esquema', () => {
    it('antes dos dados de vida gastos (#217)', async () => {
      await expectRoundTrip(BEFORE_HIT_DICE, {
        // Decision: the legacy dice left (3 of 5) become what was spent, in the new shape, on the
        // next save (20261115132914_hit_dice_spent.sql). The sheet still shows d10 and 3 left.
        hitDice: { die: 'd10', spent: 2 },
      });
    });

    it('dados de vida gastos, recursos de classe e edição (#217)', async () => {
      await expectRoundTrip(HIT_DICE_AND_RESOURCES);
    });

    it('salvaguardas explícitas e proficiências (#239, #244)', async () => {
      await expectRoundTrip(EXPLICIT_SAVES_AND_PROFICIENCIES);
    });

    it('edição 2024 com escolhas da classe (#243, #246)', async () => {
      await expectRoundTrip(CLASS_CHOICES_2024);
    });

    it('ações salvas, geradas ocultas e opções da ficha (#365)', async () => {
      await expectRoundTrip(ACTIONS_AND_SETTINGS);
    });

    it('CA automática (FICHA-12): a marca e o número digitado passam por ler e salvar', async () => {
      await expectRoundTrip({
        name: 'Era 4 - CA automática',
        systemData: { ...HIT_DICE_AND_RESOURCES.systemData, ac: 15, acAutomatic: true },
      });
    });

    it('CA automática pelo caso de uso: outra edição não tira a marca; só `ac` deixa manual', async () => {
      const id = await insert({
        name: 'Era 4 - CA pelo caso de uso',
        systemData: { ...HIT_DICE_AND_RESOURCES.systemData, ac: 15, acAutomatic: true },
      });
      const save = (updates: Record<string, unknown>) =>
        new UpdateCharacterUseCase(repo).execute({ id, ownerUsername: ownerId, updates });

      await save({ name: 'Outro nome', level: 4 });
      expect((await rawRow(id)).system_data).toMatchObject({ ac: 15, acAutomatic: true });
      // An app that only knows `ac`
      await save({ ac: 17 });
      expect((await rawRow(id)).system_data).toMatchObject({ ac: 17 });
      expect((await rawRow(id)).system_data).not.toHaveProperty('acAutomatic');
      await save({ acAutomatic: true });
      expect((await rawRow(id)).system_data).toMatchObject({ ac: 17, acAutomatic: true });
    });

    it('ações salvas pelo caso de uso, salvando só o nome depois', async () => {
      const id = await insert(ACTIONS_AND_SETTINGS);
      const before = await rawRow(id);
      await new UpdateCharacterUseCase(repo).execute({
        id,
        ownerUsername: ownerId,
        updates: { name: 'Outro nome' },
      });
      expect((await rawRow(id)).system_data).toEqual(before.system_data);
    });

    it('system_data vazio', async () => {
      // Finding: a sheet without these keys gets the mapper's defaults written into it on the
      // next save; what it showed does not change (issue to open: defaults written on save)
      await expectRoundTrip(EMPTY_SYSTEM_DATA, {
        class: '',
        race: '',
        ac: 10,
        speed: 30,
        initiative: 0,
        passivePerception: 10,
        hpTemp: 0,
        skills: {},
        savingThrowProficiencies: {},
      });
    });
  });

  describe('casos de borda', () => {
    const base = HIT_DICE_AND_RESOURCES.systemData;

    // The API accepts 0 for all three (characters.schemas.ts), so a person can save it
    it('CA 0', async () => {
      // Finding: `|| 10` in the dnd5e mapper reads AC 0 as 10 and the save writes 10
      // (issue to open: zero read as the default)
      await expectRoundTrip({ name: 'Borda - CA 0', systemData: { ...base, ac: 0 } }, { ac: 10 });
    });

    it('deslocamento 0', async () => {
      // Finding: `|| 30` reads speed 0 as 30 (feet) and the save writes 30
      // (issue to open: zero read as the default)
      await expectRoundTrip(
        { name: 'Borda - deslocamento 0', systemData: { ...base, speed: 0 } },
        { speed: 30 },
      );
    });

    it('percepção passiva 0', async () => {
      // Finding: `|| 10` reads passive perception 0 as 10 and the save writes 10
      // (issue to open: zero read as the default)
      await expectRoundTrip(
        { name: 'Borda - percepção 0', systemData: { ...base, passivePerception: 0 } },
        { passivePerception: 10 },
      );
    });

    it('iniciativa, PV temporário e XP 0 ficam 0', async () => {
      await expectRoundTrip({
        name: 'Borda - zeros que ficam',
        systemData: { ...base, initiative: 0, hpTemp: 0, xp: 0 },
      });
    });

    const UNKNOWN_KEYS: SheetFixture = {
      name: 'Borda - chaves desconhecidas',
      systemData: {
        ...base,
        // Made up: a key a newer or older app could have saved
        notes: 'Anotação inventada',
        // Names an older app used (characterClass until 2026-03; spellsKnown and lore until
        // their own tables; coins until the inventory, #138)
        characterClass: 'fighter',
        spellsKnown: ['fire-bolt'],
        backstory: 'História inventada',
        coins: { cp: 0, sp: 5, ep: 0, gp: 12, pp: 0 },
      },
    };
    const UNKNOWN_KEYS_DROPPED = {
      // Finding: `toRow` rebuilds system_data from `toJSON()`, so a key the mapper does not read
      // is gone after the next save (issue to open: unknown system_data keys dropped on save)
      notes: REMOVED,
      characterClass: REMOVED,
      spellsKnown: REMOVED,
      backstory: REMOVED,
      // Decision: coins left system_data without a copy (docs/plans/2026-11-02-itens-e-mochila.md:
      // nobody had coins in production). Dropping them is expected.
      coins: REMOVED,
    };

    it('chaves que o mapper não lê', async () => {
      await expectRoundTrip(UNKNOWN_KEYS, UNKNOWN_KEYS_DROPPED);
    });

    it('chaves que o mapper não lê, salvando só o nome pelo caso de uso', async () => {
      // The app's path: editing any field rewrites the whole row the same way
      const id = await insert(UNKNOWN_KEYS);
      const before = await rawRow(id);
      await new UpdateCharacterUseCase(repo).execute({
        id,
        ownerUsername: ownerId,
        updates: { name: 'Outro nome' },
      });
      const after = await rawRow(id);

      expect(after.name).toBe('Outro nome');
      expect(after.system_data).toEqual(withChanges(before.system_data, UNKNOWN_KEYS_DROPPED));
    });

    it('PV atual acima do máximo, cor nula e fundo vazio', async () => {
      await expectRoundTrip(
        {
          name: 'Borda - PV e cor',
          columns: { hp_current: 50, hp_max: 10, theme_color: null, sheet_background_url: '' },
          systemData: base,
        },
        {},
        {
          // Finding: HealthPoints clamps the current HP to the max on read and the save writes
          // the clamped value; no CHECK keeps hp_current <= hp_max (issue to open)
          hp_current: 10,
          // Finding: a null theme_color is saved as the code's default '#6d28d9', which is not
          // the column's default '#663399' (issue to open)
          theme_color: '#6d28d9',
          // Decision: an empty background means no background; null is the same thing
          sheet_background_url: null,
        },
      );
    });

    it('PV atual negativo vira 0', async () => {
      await expectRoundTrip(
        { name: 'Borda - PV negativo', columns: { hp_current: -3, hp_max: 10 }, systemData: base },
        {},
        // Finding: same clamp as above, from below; no CHECK on hp_current (issue to open)
        { hp_current: 0 },
      );
    });

    it('PV máximo 0 não abre, nem a lista da dona', async () => {
      // Finding: hp_max has no CHECK, and `HealthPoints` throws for a max below 1, so the sheet
      // cannot be read at all, and one such row breaks the owner's whole list (issue to open)
      const id = await insert({
        name: 'Borda - PV máximo 0',
        columns: { hp_current: 0, hp_max: 0 },
        systemData: base,
      });
      await insert({ name: 'Borda - ficha boa', systemData: base });

      await expect(repo.findById(id)).rejects.toMatchObject({
        code: CharacterErrorCodes.DOMAIN_HP_MAX_BELOW_ONE,
      });
      await expect(repo.findByOwner(ownerId)).rejects.toMatchObject({
        code: CharacterErrorCodes.DOMAIN_HP_MAX_BELOW_ONE,
      });
      // Nothing was written: the row is still as it was
      expect((await rawRow(id)).hp_max).toBe(0);
    });
  });
});

import { describe, expect, it, vi } from 'vitest';

import type { HomebrewEntry, HomebrewEntryRepo } from '../domain/homebrew-entry.repo';
import { HomebrewSpells, SpellsWithHomebrew, toHomebrewSpellDto } from './dnd5e-homebrew-spells';

const ID = '0b6f8a2e-4c1d-4e5f-9a7b-1c2d3e4f5a6b';
const KEY = `dnd5e:homebrew:spell:${ID}`;

const entry = (data: unknown, archivedAt: string | null = null): HomebrewEntry => ({
  id: ID,
  ownerId: 'owner',
  system: 'dnd_5e',
  type: 'spell',
  name: 'Moonlit Bolt',
  data,
  schemaVersion: 1,
  createdAt: '2026-12-14T00:00:00Z',
  updatedAt: '2026-12-14T01:00:00Z',
  archivedAt,
});

const BOLT = {
  edition: '2014',
  level: 2,
  school: 'evocation',
  classes: ['wizard'],
  components: ['V', 'S'],
  castingTime: 'reaction',
  castingValue: 1,
  trigger: 'which you take when a creature hits you',
  rangeUnit: 'feet',
  rangeValue: 60,
  durationUnit: 'minute',
  durationValue: 1,
  concentration: true,
  ritual: false,
  description: 'The target is {@condition blinded}.',
  higherLevel: 'One more target per slot level above 2.',
};

describe('magia homebrew como magia do SRD', () => {
  it('tem a chave, os campos da ficha e as condições do livro da edição', () => {
    expect(toHomebrewSpellDto(entry(BOLT))).toMatchObject({
      id: KEY,
      edition: '2014',
      level: 2,
      classes: ['wizard'],
      trigger: 'which you take when a creature hits you',
      durationUnit: 'minute',
      durationValue: 1,
      concentration: true,
      isScaling: true,
      conditions: ['dnd5e:srd-5.1:condition:blinded'],
      homebrew: { archived: false, rulesSource: 'srd-5.1', updatedAt: '2026-12-14T01:00:00Z' },
    });
    expect(toHomebrewSpellDto(entry(BOLT)).homebrew).not.toHaveProperty('invalid');
  });

  it('dado salvo que não passa mais no schema ainda mostra a magia, sem quebrar a ficha', () => {
    const dto = toHomebrewSpellDto(entry({ level: 'x', description: 'Old text' }, '2026-12-15'));
    expect(dto).toMatchObject({ id: KEY, name: 'Moonlit Bolt', level: 0, classes: [] });
    expect(dto.homebrew?.archived).toBe(true);
    // Level 0 here is a placeholder, not a cantrip: the flags keep it from being rolled or listed as one
    expect(dto.homebrew).toMatchObject({ invalid: true, levelUnknown: true });
  });

  it('estragada em outro campo, o nível que dá para ler vale', () => {
    const dto = toHomebrewSpellDto(entry({ ...BOLT, level: 0, school: 42 }));
    expect(dto).toMatchObject({ level: 0, homebrew: { invalid: true } });
    expect(dto.homebrew).not.toHaveProperty('levelUnknown');
    expect(toHomebrewSpellDto(entry(BOLT)).homebrew).not.toHaveProperty('levelUnknown');
  });

  it('dado gravado por fora do app com tipos errados não quebra a ficha nem chega ao navegador', () => {
    const dto = toHomebrewSpellDto(
      entry({
        description: { x: 1 },
        higherLevel: ['no'],
        level: 99,
        school: 42,
        castingTime: '<script>',
        classes: [{}, 'wizard', 'wizard', 'fighter'],
        components: ['V', 'X'],
        damageType: 'love',
        concentration: 'yes',
      }),
    );
    expect(dto).toMatchObject({
      level: 0,
      school: 'evocation',
      castingTime: null,
      classes: ['wizard'],
      components: ['V'],
      description: '',
      higherLevel: null,
      concentration: false,
      conditions: [],
    });
    expect(dto.damageType).toBeUndefined();
    expect(dto.homebrew?.invalid).toBe(true);
  });
});

describe('mecânica (R401) na magia homebrew', () => {
  const mechanics = {
    attack: 'ranged',
    effects: [
      {
        kind: 'damage',
        damageType: 'radiant',
        formula: '2d8',
        scaling: { by: 'slot', every: 1, add: '1d8' },
      },
    ],
  };

  it('com o bloco, ele é servido e o resto não muda; sem ele, o campo não aparece', () => {
    const plain = toHomebrewSpellDto(entry(BOLT));
    expect(plain).not.toHaveProperty('mechanics');
    expect(toHomebrewSpellDto(entry({ ...BOLT, mechanics }))).toEqual({ ...plain, mechanics });
  });

  it('com o bloco estragado, aparece marcada como inválida, sem a mecânica', () => {
    for (const bad of ['x', 7, [], { effects: 'x' }, { attack: 'magic', effects: [{}] }]) {
      const dto = toHomebrewSpellDto(entry({ ...BOLT, mechanics: bad }));
      expect(dto).toMatchObject({ level: 2, castingTime: 'reaction' });
      expect(dto).not.toHaveProperty('mechanics');
      expect(dto.homebrew).toMatchObject({ invalid: true, mechanicsLost: true });
      expect(dto.homebrew).not.toHaveProperty('salvagedMechanics');
    }
    // Null is what a removal means: nothing to warn about
    expect(toHomebrewSpellDto(entry({ ...BOLT, mechanics: null }))).toEqual(
      toHomebrewSpellDto(entry(BOLT)),
    );
  });

  /** What a damaged entry serves: the spell's mechanics, and what goes to the form apart. */
  const read = (data: object) => {
    const { mechanics: served, homebrew } = toHomebrewSpellDto(entry(data));
    return { served, salvaged: homebrew?.salvagedMechanics, lost: homebrew?.mechanicsLost };
  };

  it('uma linha estragada nunca deixa as outras passarem pela magia inteira', () => {
    // Ice Storm-like: the second line is refused, so 2d8 alone is not the spell's damage
    const iceStorm = {
      save: { ability: 'DEX', onSuccess: 'half' },
      effects: [
        { kind: 'damage', damageType: 'bludgeoning', formula: '2d8' },
        { kind: 'damage', damageType: 'cold', formula: '4d6-1' },
      ],
    };
    expect(read({ ...BOLT, mechanics: iceStorm })).toEqual({
      served: undefined,
      salvaged: { ...iceStorm, effects: [iceStorm.effects[0]] },
      lost: true,
    });
    // An attack and a save at once: one stays, for the form only
    const both = { ...mechanics, save: { ability: 'DEX', onSuccess: 'none' } };
    expect(read({ ...BOLT, mechanics: both })).toEqual({
      served: undefined,
      salvaged: mechanics,
      lost: true,
    });
  });

  it('do bloco estragado, as partes que dá para ler chegam ao formulário', () => {
    const good = mechanics.effects[0];
    expect(
      read({
        ...BOLT,
        mechanics: {
          save: { ability: 'DEX', onSuccess: 'half' },
          projectiles: { count: 99 },
          effects: [good, { ...good, formula: 'lots' }, null],
          repeats: true,
          partial: ['later-effect'],
          more: 'x',
        },
      }).salvaged,
    ).toEqual({
      save: { ability: 'DEX', onSuccess: 'half' },
      effects: [good],
      repeats: true,
      partial: ['later-effect'],
    });
    expect(
      read({ ...BOLT, mechanics: { effects: Array(6).fill(good) } }).salvaged?.effects,
    ).toHaveLength(4);
  });

  it('o bloco bom de uma entrada estragada vai inteiro ao formulário, e não é servido', () => {
    for (const data of [
      { ...BOLT, level: 0, mechanics },
      { ...BOLT, level: 'third', mechanics },
      { ...BOLT, school: 42, mechanics },
    ]) {
      expect(read(data)).toEqual({ served: undefined, salvaged: mechanics, lost: undefined });
    }
  });

  /** Edits the saved entry with `input` and gives back the `data` that was written. */
  const edit = async (saved: unknown, input: object) => {
    const repo = {
      findByIds: vi.fn(async () => [entry(saved)]),
      update: vi.fn(async (_owner, _kind, _id, changes: { data: unknown }) => entry(changes.data)),
    };
    const spells = new HomebrewSpells(repo as unknown as HomebrewEntryRepo);
    await spells.update('owner', ID, { name: 'Moonlit Bolt', ...input });
    return repo.update.mock.calls[0][3].data;
  };

  it('uma edição de uma aba antiga, que não fala do bloco, guarda o que está salvo', async () => {
    expect(await edit({ ...BOLT, mechanics }, { ...BOLT, level: 3 })).toEqual({
      ...BOLT,
      level: 3,
      mechanics,
    });
    expect(await edit(BOLT, BOLT)).toEqual(BOLT);
  });

  it('a edição que traz o bloco vale, e o que não serve mais não impede de salvar', async () => {
    const other = { save: { ability: 'WIS', onSuccess: 'none' }, effects: [] };
    expect(await edit({ ...BOLT, mechanics }, { ...BOLT, mechanics: other })).toEqual({
      ...BOLT,
      mechanics: other,
    });
    // A cantrip takes no slot, so the saved growth has no meaning
    expect(await edit({ ...BOLT, mechanics }, { ...BOLT, level: 0 })).toEqual({
      ...BOLT,
      level: 0,
    });
    expect(await edit({ ...BOLT, mechanics: { effects: 'x' } }, BOLT)).toEqual(BOLT);
  });

  it('a edição que manda null tira o bloco, e nada fica salvo no lugar', async () => {
    const data = await edit({ ...BOLT, mechanics }, { ...BOLT, mechanics: null });
    expect(data).toEqual(BOLT);
    expect(data).not.toHaveProperty('mechanics');
  });

  it('criar com null é criar sem mecânica', async () => {
    const create = vi.fn(async (_owner: string, saved: { data: unknown }) => entry(saved.data));
    const spells = new HomebrewSpells({ create } as unknown as HomebrewEntryRepo);
    const made = await spells.create('owner', { name: 'Bolt', ...BOLT, mechanics: null });
    expect(create.mock.calls[0][1].data).toEqual(BOLT);
    expect(create.mock.calls[0][1].data).not.toHaveProperty('mechanics');
    expect(made).not.toHaveProperty('mechanics');
  });
});

describe('SpellsWithHomebrew', () => {
  const srd = {
    findByKeys: vi.fn(async (keys: string[]) => keys.map((id) => ({ id, name: id }) as never)),
  };
  const homebrew = {
    findByKeys: vi.fn(async () => [toHomebrewSpellDto(entry(BOLT))]),
    findOnCharacter: vi.fn(async () => [toHomebrewSpellDto(entry(BOLT))]),
  };

  it('junta as duas fontes na ordem das chaves; a homebrew vem da biblioteca', async () => {
    const lookup = new SpellsWithHomebrew(srd, homebrew);
    const found = await lookup.findByKeys(['dnd5e:srd-5.2:spell:fire-bolt', KEY]);
    expect(found.map((s) => s.id)).toEqual(['dnd5e:srd-5.2:spell:fire-bolt', KEY]);
    expect(srd.findByKeys).toHaveBeenCalledWith(['dnd5e:srd-5.2:spell:fire-bolt'], undefined);
    expect(homebrew.findByKeys).toHaveBeenCalledWith([KEY]);
  });

  it('pela ficha, a homebrew é lida pela ficha, não pela biblioteca de quem lê', async () => {
    homebrew.findByKeys.mockClear();
    await new SpellsWithHomebrew(srd, homebrew).onCharacter('c1').findByKeys([KEY]);
    expect(homebrew.findOnCharacter).toHaveBeenCalledWith('c1', [KEY]);
    expect(homebrew.findByKeys).not.toHaveBeenCalled();
  });
});

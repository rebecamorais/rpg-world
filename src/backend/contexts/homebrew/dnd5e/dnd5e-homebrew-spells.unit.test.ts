import { describe, expect, it, vi } from 'vitest';

import type { HomebrewEntry } from '../domain/homebrew-entry.repo';
import { SpellsWithHomebrew, toHomebrewSpellDto } from './dnd5e-homebrew-spells';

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

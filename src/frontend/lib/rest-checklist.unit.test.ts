import { describe, expect, it } from 'vitest';

import { MONK } from '@frontend/components/character/resources/fixtures';

import { buildResourceBoxes } from '@shared/systems/dnd5e/class-resources';
import type { ClassResourcesContent } from '@shared/systems/dnd5e/class-resources';

import { buildRestChecklist } from './rest-checklist';

const boxesOf = (content: ClassResourcesContent | null, level: number) =>
  content
    ? buildResourceBoxes({
        content,
        subclassId: null,
        level,
        attributes: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
        state: undefined,
      })
    : [];

const BARD: ClassResourcesContent = {
  classId: 'bard',
  edition: '2014',
  hitDie: 8,
  resources: [
    {
      feature: 'f',
      level: 1,
      id: 'bardic-inspiration',
      name: 'Bardic Inspiration',
      description: 'd',
      unit: 'uses',
      max: { type: 'classLevel', multiplier: 1 },
      recovery: [
        { rest: 'long', amount: 'all' },
        { rest: 'short', amount: 'all', fromLevel: 5 },
      ],
    },
  ],
  subclass: { id: 'lore', names: ['Lore'], resources: [] },
};

const base = {
  conMod: 2,
  hitDice: [{ die: 'd8', left: 3 }],
  magic: null,
  hasPactSlots: false,
};

describe('buildRestChecklist', () => {
  it('monge 5 no descanso curto: dados de vida, Ki, lembrete e sem PV cheio', () => {
    const items = buildRestChecklist({
      ...base,
      rest: 'short',
      level: 5,
      boxes: boxesOf(MONK, 5),
    });
    expect(items.map((i) => [i.message, i.values])).toEqual([
      ['spendHitDice', { die: 'd8', bonus: '+2', left: 3 }],
      ['boxBack', { name: 'Ki', amount: 'all' }],
      ['notBackShort', undefined],
    ]);
    expect(items.some((i) => i.message === 'fullHp')).toBe(false);
  });

  it('usa o sinal de menos de verdade no bônus negativo', () => {
    const [first] = buildRestChecklist({
      ...base,
      conMod: -1,
      rest: 'short',
      level: 1,
      boxes: [],
    });
    expect(first.values?.bonus).toBe('−1');
  });

  it('descanso longo no nível 5: metade dos dados de vida e Ki', () => {
    const items = buildRestChecklist({
      ...base,
      rest: 'long',
      level: 5,
      boxes: boxesOf(MONK, 5),
    });
    expect(items.map((i) => i.message)).toEqual(['fullHp', 'hitDiceBack', 'boxBack']);
    expect(items[1].values).toEqual({ count: 2 });
  });

  it('com PV temporário, o descanso longo lembra de zerar (à mão)', () => {
    const items = buildRestChecklist({
      ...base,
      rest: 'long',
      level: 5,
      boxes: [],
      hasTempHp: true,
    });
    expect(items.map((i) => i.message)).toEqual(['fullHp', 'tempHpGone', 'hitDiceBack']);
    expect(items[1].target).toBe('sheet-hp');
  });

  it('o descanso curto não fala do PV temporário', () => {
    const items = buildRestChecklist({
      ...base,
      rest: 'short',
      level: 5,
      boxes: [],
      hasTempHp: true,
    });
    expect(items.some((i) => i.message === 'tempHpGone')).toBe(false);
  });

  it('descanso longo no nível 1 devolve ao menos 1 dado', () => {
    const items = buildRestChecklist({ ...base, rest: 'long', level: 1, boxes: [] });
    expect(items[1].values).toEqual({ count: 1 });
  });

  it.each([
    // SRD 5.1: half the level, minimum one; a sheet without edition is 2014
    [undefined, 4],
    ['2014', 4],
    // SRD 5.2.1: all of them
    ['2024', 8],
  ] as const)('descanso longo, edição %s, nível 8: recupera %i dados', (edition, count) => {
    const items = buildRestChecklist({
      ...base,
      rest: 'long',
      level: 8,
      boxes: [],
      edition,
    });
    expect(items.find((i) => i.id === 'hit-dice-back')?.values).toEqual({ count });
  });

  it('bardo 4 não recupera Inspiração no curto, bardo 5 sim', () => {
    const at = (level: number) =>
      buildRestChecklist({
        ...base,
        rest: 'short',
        level,
        boxes: boxesOf(BARD, level),
      }).some((i) => i.message === 'boxBack');
    expect(at(4)).toBe(false);
    expect(at(5)).toBe(true);
  });

  it('com dados de tipos diferentes, um lembrete para cada um', () => {
    const items = buildRestChecklist({
      ...base,
      rest: 'short',
      level: 8,
      hitDice: [
        { die: 'd10', left: 5 },
        { die: 'd8', left: 1 },
      ],
      boxes: [],
    });
    expect(items.map((i) => [i.id, i.values])).toEqual([
      ['spend-hit-dice', { die: 'd10', bonus: '+2', left: 5 }],
      ['spend-hit-dice:d8', { die: 'd8', bonus: '+2', left: 1 }],
      ['not-back-short', undefined],
    ]);
    // Each "go" lands on its own die's row
    expect(items.map((i) => i.target)).toEqual(['sheet-hit-dice', 'sheet-hit-dice-d8', null]);
  });

  it('espaços de pacto no curto e espaços de magia no longo', () => {
    const short = buildRestChecklist({
      ...base,
      rest: 'short',
      level: 3,
      boxes: [],
      hasPactSlots: true,
    });
    expect(short.map((i) => i.message)).toContain('pactSlotsBack');
    const long = buildRestChecklist({
      ...base,
      rest: 'long',
      level: 3,
      boxes: [],
      magic: 'slots',
    });
    expect(long.map((i) => i.message)).toContain('spellSlotsBack');
    expect(long.map((i) => i.message)).not.toContain('spellPointsBack');
  });

  it('pacto separado: entra nos dois descansos, e o curto fala dos outros espaços', () => {
    const at = (rest: 'short' | 'long', pactSeparate: boolean) =>
      buildRestChecklist({
        ...base,
        rest,
        level: 5,
        boxes: [],
        hasPactSlots: true,
        pactSeparate,
      }).map((i) => i.message);
    expect(at('short', true)).toEqual(['spendHitDice', 'pactSlotsBack', 'notBackShortPact']);
    expect(at('long', true)).toContain('pactSlotsBack');
    expect(at('long', true)).not.toContain('spellSlotsBack');
    // Kept with the ordinary slots: the reminder of always on the short one, and nothing else
    expect(at('short', false)).toEqual(['spendHitDice', 'pactSlotsBack', 'notBackShort']);
    expect(at('long', false)).not.toContain('pactSlotsBack');
  });

  it('pontos de magia voltam no longo, e só no longo', () => {
    const at = (rest: 'short' | 'long') =>
      buildRestChecklist({ ...base, rest, level: 3, boxes: [], magic: 'points' });
    const long = at('long').find((i) => i.message === 'spellPointsBack');
    expect(long?.target).toBe('sheet-spell-slots');
    expect(at('long').map((i) => i.message)).not.toContain('spellSlotsBack');
    expect(at('short').map((i) => i.message)).not.toContain('spellPointsBack');
  });

  it('Canção de Descanso no descanso curto, logo depois dos dados de vida; não no longo', () => {
    const songOfRest = { name: 'Song of Rest (d8)', die: 8 };
    const short = buildRestChecklist({
      ...base,
      rest: 'short',
      level: 9,
      boxes: [],
      songOfRest,
    });
    expect(short.slice(0, 2).map((i) => [i.id, i.message, i.values])).toEqual([
      ['spend-hit-dice', 'spendHitDice', { die: 'd8', bonus: '+2', left: 3 }],
      ['song-of-rest', 'songOfRest', { name: 'Song of Rest (d8)', die: '1d8' }],
    ]);
    const long = buildRestChecklist({
      ...base,
      rest: 'long',
      level: 9,
      boxes: [],
      songOfRest,
    });
    expect(long.some((i) => i.id === 'song-of-rest')).toBe(false);
  });

  it('sem Canção de Descanso, nada muda no curto', () => {
    const items = buildRestChecklist({ ...base, rest: 'short', level: 5, boxes: [] });
    expect(items.some((i) => i.id === 'song-of-rest')).toBe(false);
  });

  const long = { ...base, rest: 'long' as const, level: 1, boxes: [] };
  const reminder = (input: Parameters<typeof buildRestChecklist>[0]) =>
    buildRestChecklist(input).find((item) => item.id === 'heroic-inspiration');

  it('descanso longo: lembra a Inspiração Heroica', () => {
    expect(reminder({ ...long, heroicInspiration: 'gain' })).toEqual({
      id: 'heroic-inspiration',
      target: 'sheet-inspiration',
      message: 'heroicInspirationGain',
    });
    expect(reminder({ ...long, heroicInspiration: 'already' })?.message).toBe(
      'heroicInspirationAlready',
    );
    expect(reminder({ ...long, heroicInspiration: null })).toBeUndefined();
  });

  it('a Inspiração Heroica é o último item do descanso longo', () => {
    const items = buildRestChecklist({ ...long, magic: 'slots', heroicInspiration: 'gain' });
    expect(items.at(-1)?.id).toBe('heroic-inspiration');
  });

  it('descanso curto nunca lembra a Inspiração Heroica', () => {
    expect(reminder({ ...long, rest: 'short', heroicInspiration: 'gain' })).toBeUndefined();
  });
});

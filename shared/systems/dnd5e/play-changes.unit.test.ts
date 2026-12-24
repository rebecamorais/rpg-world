import { describe, expect, it } from 'vitest';

import { type PlayState, applyPlay, playIgnored, splitPlay } from './play-changes';

const PACT = 'class:warlock:pact-slots';
const RAGE = 'class:barbarian:rage';
const OWN = 'custom:0193c0de-0000-7000-8000-000000000000';
const own = { name: 'Amuleto', max: 3, recovery: [], source: 'item' as const };

const sheet: PlayState = {
  level: 5,
  spellSlots: { '1': { max: 4, used: 1 }, '2': { max: 3, used: 0 } },
  hitDice: { die: 'd8', spent: 1 },
  spellPoints: { max: 27, current: 20 },
  resources: {
    [RAGE]: { used: 1, overrides: { max: 5, color: 'red' } },
    [OWN]: { used: 0, custom: own },
    [PACT]: { used: 1, hidden: false },
  },
};

describe('splitPlay', () => {
  it('gastar um espaço manda só o círculo tocado, sem o máximo', () => {
    const spellSlots = { ...sheet.spellSlots, '1': { max: 4, used: 2 } };
    expect(splitPlay(sheet, { spellSlots })).toEqual({ play: { spellSlotsUsed: { '1': 2 } } });
  });

  it('no descanso vão todos os círculos, também o que aqui parece inteiro', () => {
    const spellSlots = { '1': { max: 4, used: 0 }, '2': { max: 3, used: 0 } };
    expect(splitPlay(sheet, { hpCurrent: 9, spellSlots }, { everySlot: true })).toEqual({
      hpCurrent: 9,
      play: { spellSlotsUsed: { '1': 0, '2': 0 } },
    });
  });

  it.each([
    ['outro máximo', { '1': { max: 5, used: 2 }, '2': { max: 3, used: 0 } }],
    ['um círculo a menos', { '1': { max: 4, used: 2 } }],
    ['um círculo trocado', { '1': { max: 4, used: 2 }, '3': { max: 3, used: 0 } }],
  ])('espaços com %s vão inteiros: é edição', (_, spellSlots) => {
    expect(splitPlay(sheet, { spellSlots })).toEqual({ spellSlots });
  });

  it('dado de vida: só os gastos; com outro dado, inteiro', () => {
    expect(splitPlay(sheet, { hitDice: { die: 'd8', spent: 3 } })).toEqual({
      play: { hitDiceSpent: 3 },
    });
    const other = { hitDice: { die: 'd10' as const, spent: 3 } };
    expect(splitPlay(sheet, other)).toEqual(other);
  });

  it('dado de vida por tipo: os gastos de cada um vão junto do total', () => {
    const hitDice = { die: 'd8' as const, spent: 3, spentByDie: { d8: 1, d10: 2 } };
    const play = { hitDiceSpent: 3, hitDiceSpentByDie: { d8: 1, d10: 2 } };
    expect(splitPlay(sheet, { hitDice })).toEqual({ play });
    expect(applyPlay(sheet, play)).toEqual({ hitDice });
  });

  it('dado de vida de uma ficha no formato antigo é lido igual', () => {
    const legacy = { ...sheet, hitDice: { total: '5d8', current: 4 } as never };
    expect(splitPlay(legacy, { hitDice: { die: 'd8', spent: 2 } })).toEqual({
      play: { hitDiceSpent: 2 },
    });
  });

  it('pontos de magia: só os atuais; com outro máximo, inteiros', () => {
    expect(splitPlay(sheet, { spellPoints: { max: 27, current: 5 } })).toEqual({
      play: { spellPointsCurrent: 5 },
    });
    const other = { spellPoints: { max: 30, current: 5 } };
    expect(splitPlay(sheet, other)).toEqual(other);
    expect(splitPlay({ level: 1 }, { spellPoints: { max: 0, current: 5 } })).toEqual({
      play: { spellPointsCurrent: 5 },
    });
  });

  it('recursos: o gasto vai sozinho, a caixinha editada vai inteira', () => {
    const edited = { used: 0, custom: { ...own, max: 9 } };
    expect(
      splitPlay(sheet, {
        resources: {
          // Same settings in another order, as the database may return them
          [RAGE]: { overrides: { max: 5, color: 'red' }, used: 2 },
          [OWN]: edited,
          'class:monk:ki': { used: 1 },
        },
      }),
    ).toEqual({
      resources: { [OWN]: edited },
      play: { resourcesUsed: { [RAGE]: 2, 'class:monk:ki': 1 } },
    });
  });

  it('sem gasto nenhum, nada muda', () => {
    expect(splitPlay(sheet, { hpCurrent: 3 })).toEqual({ hpCurrent: 3 });
  });
});

describe('applyPlay', () => {
  it('cada gasto entra na ficha de agora, com o máximo, o dado e os ajustes dela', () => {
    const play = {
      spellSlotsUsed: { '1': 3 },
      hitDiceSpent: 2,
      spellPointsCurrent: 4,
      resourcesUsed: { [RAGE]: 4, [OWN]: 1, [PACT]: 2, 'class:monk:ki': 1 },
    };
    const fields = applyPlay(sheet, play);
    expect(fields).toEqual({
      spellSlots: { '1': { max: 4, used: 3 }, '2': { max: 3, used: 0 } },
      hitDice: { die: 'd8', spent: 2 },
      spellPoints: { max: 27, current: 4 },
      resources: {
        [RAGE]: { used: 4, overrides: { max: 5, color: 'red' } },
        [OWN]: { used: 1, custom: own },
        [PACT]: { used: 2, hidden: false },
        'class:monk:ki': { used: 1 },
      },
    });
    // Twice gives the same
    expect(applyPlay({ ...sheet, ...fields }, play)).toEqual(fields);
  });

  it('o que a ficha não tem mais fica de fora', () => {
    const now: PlayState = {
      level: 5,
      spellSlots: { '2': { max: 3, used: 0 } },
      resources: { [PACT]: { used: 0, hidden: true } },
    };
    expect(
      applyPlay(now, { spellSlotsUsed: { '1': 1 }, resourcesUsed: { [OWN]: 1, [PACT]: 1 } }),
    ).toEqual({});
    expect(applyPlay({ level: 5 }, { resourcesUsed: { [PACT]: 1 } })).toEqual({});
  });

  it('o mesmo círculo, mudado para o máximo novo, continua com ele', () => {
    const now = { ...sheet, spellSlots: { '1': { max: 2, used: 0 } } };
    expect(applyPlay(now, { spellSlotsUsed: { '1': 3, '9': 1 } })).toEqual({
      spellSlots: { '1': { max: 2, used: 3 } },
    });
  });
});

describe('playIgnored', () => {
  it.each([
    ['espaço', { spellSlotsUsed: { '1': 1 } }, { spellSlotsUsed: { '9': 1 } }],
    ['recurso', { resourcesUsed: { [RAGE]: 1 } }, { resourcesUsed: { [OWN]: 2 } }],
    ['dado de vida', { hitDiceSpent: 1 }, { hitDiceSpent: 2 }],
    ['pontos', { spellPointsCurrent: 20 }, { spellPointsCurrent: 2 }],
  ])('%s: guardado ou não, pela resposta', (_, kept, left) => {
    expect(playIgnored(kept, sheet)).toBe(false);
    expect(playIgnored(left, sheet)).toBe(true);
    // An app version that doesn't know `play` answers without the state: nothing was saved
    expect(playIgnored(kept, {})).toBe(true);
    expect(playIgnored(kept, undefined)).toBe(true);
  });

  it('zero dados gastos numa resposta sem o campo também conta como não guardado', () => {
    expect(playIgnored({ hitDiceSpent: 0 }, { level: 5 })).toBe(true);
  });
});

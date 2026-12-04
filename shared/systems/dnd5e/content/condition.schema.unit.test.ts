import { describe, expect, it } from 'vitest';

import {
  conditionDataSchema,
  conditionTextSchema,
  conditionTranslationSchema,
} from './condition.schema';

describe('schema das condições', () => {
  it('aceita condição com e sem nível', () => {
    expect(conditionDataSchema.safeParse({ id: 'prone' }).success).toBe(true);
    expect(conditionDataSchema.safeParse({ id: 'exhaustion', maxLevel: 6 }).success).toBe(true);
  });

  const table = {
    kind: 'table',
    levels: [
      ['ability-check-disadvantage'],
      ['speed-halved'],
      ['attack-disadvantage', 'saving-throw-disadvantage'],
      ['hp-max-halved'],
      ['speed-zero'],
      ['death'],
    ],
  };
  const perLevel = { kind: 'per-level', d20TestPenalty: 2, speedPenaltyFt: 5, deathAt: 6 };

  it('aceita o efeito da exaustão nos dois modelos (2014 por tabela, 2024 por nível)', () => {
    for (const exhaustion of [table, perLevel]) {
      expect(
        conditionDataSchema.safeParse({ id: 'exhaustion', maxLevel: 6, exhaustion }).success,
      ).toBe(true);
    }
  });

  it.each([
    ['tabela com 5 níveis', { ...table, levels: table.levels.slice(0, 5) }],
    ['nível da tabela sem efeito', { ...table, levels: [...table.levels.slice(0, 5), []] }],
    ['efeito desconhecido', { ...table, levels: [...table.levels.slice(0, 5), ['sleepy']] }],
    ['penalidade zero', { ...perLevel, d20TestPenalty: 0 }],
    ['morte acima do nível máximo', { ...perLevel, deathAt: 7 }],
  ])('recusa efeito da exaustão com %s', (_, exhaustion) => {
    expect(
      conditionDataSchema.safeParse({ id: 'exhaustion', maxLevel: 6, exhaustion }).success,
    ).toBe(false);
  });

  it.each([
    ['tabela maior que o nível máximo', table],
    ['morte acima do nível máximo da condição', perLevel],
  ])('recusa %s', (_, exhaustion) => {
    expect(
      conditionDataSchema.safeParse({ id: 'exhaustion', maxLevel: 5, exhaustion }).success,
    ).toBe(false);
  });

  it('o efeito da exaustão só vale para a condição com nível', () => {
    expect(conditionDataSchema.safeParse({ id: 'prone', exhaustion: perLevel }).success).toBe(
      false,
    );
  });

  it.each([
    ['nível acima de 6', { id: 'exhaustion', maxLevel: 7 }],
    ['nível zero', { id: 'exhaustion', maxLevel: 0 }],
    ['id com maiúscula', { id: 'Prone' }],
  ])('recusa %s', (_, data) => {
    expect(conditionDataSchema.safeParse(data).success).toBe(false);
  });

  it('o texto precisa de nome e descrição; a tradução pode faltar campo', () => {
    expect(conditionTextSchema.safeParse({ name: 'Prone', description: '' }).success).toBe(false);
    expect(conditionTranslationSchema.safeParse({ name: 'Caído' }).success).toBe(true);
    expect(conditionTranslationSchema.safeParse({ name: '', description: '' }).success).toBe(true);
  });
});

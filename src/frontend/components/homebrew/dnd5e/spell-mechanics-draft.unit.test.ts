import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import type { SpellMechanics } from '@shared/systems/dnd5e/content/spell-mechanics.schema';

import { changedFields } from '../homebrew-form';
import {
  EMPTY_MECHANICS,
  type LineDraft,
  type MechanicsDraft,
  anyGrowthMisfits,
  formulaProblem,
  growthModesOf,
  mechanicsDraftOf,
  mechanicsInputOf,
  mechanicsParts,
  mechanicsProblems,
  newLine,
} from './spell-mechanics-draft';

const FIREBALL: SpellMechanics = {
  save: { ability: 'DEX', onSuccess: 'half' },
  effects: [
    {
      kind: 'damage',
      damageType: 'fire',
      formula: '8d6',
      scaling: { by: 'slot', every: 1, add: '1d6' },
    },
  ],
};
const draft = (changes: Partial<MechanicsDraft> = {}): MechanicsDraft => ({
  ...mechanicsDraftOf(FIREBALL)!,
  ...changes,
});
const line = (changes: Partial<LineDraft>) => ({ ...draft().lines[0], ...changes });

describe('mecânica salva no formulário e de volta', () => {
  it.each(['srd-5.1', 'srd-5.2'])('nenhum bloco do %s perde nada ao passar por ele', (source) => {
    const spells: { id: string; level: number; mechanics?: SpellMechanics }[] = JSON.parse(
      readFileSync(`content/dnd5e/${source}/spells.json`, 'utf8'),
    );
    const withBlock = spells.filter((spell) => spell.mechanics);
    expect(withBlock.length).toBeGreaterThan(90);
    for (const { level, mechanics } of withBlock) {
      const typed = mechanicsDraftOf(mechanics)!;
      expect(mechanicsInputOf(typed)).toEqual(mechanics);
      expect(mechanicsProblems(typed)).toEqual({});
      expect(anyGrowthMisfits(typed, level)).toBe(false);
    }
  });

  it('sem bloco, nada; e o que a escolha esconde não é salvo, mas fica no rascunho', () => {
    expect(mechanicsDraftOf(undefined)).toBeNull();
    const typed = draft({
      gate: 'melee',
      lines: [line({ kind: 'healing', growth: { ...line({}).growth, mode: 'none' } })],
    });
    expect(mechanicsInputOf(typed)).toEqual({
      attack: 'melee',
      effects: [{ kind: 'healing', formula: '8d6' }],
    });
    expect(typed).toMatchObject({ ability: 'DEX', lines: [{ growth: { add: '1d6' } }] });
  });

  it('uma linha nova nunca repete o id de outra', () => {
    expect(newLine(EMPTY_MECHANICS, 'damage').id).toBe(0);
    const { lines } = draft({ lines: [line({ id: 5 }), line({ id: 2 })] });
    expect(newLine({ ...EMPTY_MECHANICS, lines }, 'damage', 'cold')).toMatchObject({
      id: 6,
      damageType: 'cold',
    });
  });
});

describe('por que os dados não servem', () => {
  it.each([
    ['8d6', null],
    ['2d8 + 4', null],
    ['70', null],
    ['', 'empty'],
    ['0', 'empty'],
    ['2d7', 'faces'],
    ['1d8 + DEX', 'words'],
    ['1d8 + mod', 'words'],
    ['1d8 + força', 'words'],
    ['1d8 - 1', 'minus'],
    ['0d6', 'quantity'],
    [Array(13).fill('1').join(' + '), 'terms'],
    [`1d6${' '.repeat(120)}`, 'long'],
    ['200d6', 'limits'],
    ['60d6 + 60d8', 'limits'],
    ['1000', 'limits'],
    ['8 x 6', 'syntax'],
    ['2d', 'syntax'],
    ['1d8 ++ 2', 'syntax'],
  ])('%s: %s', (text, problem) => {
    expect(formulaProblem(text)).toBe(problem);
  });
});

describe('problemas por campo', () => {
  const growth = (changes: Partial<LineDraft['growth']>) => ({ ...line({}).growth, ...changes });
  const projectiles = (count: string, changes: Partial<LineDraft['growth']> = { mode: 'none' }) =>
    draft({ projectiles: { count, growth: growth(changes) } });
  it.each<[string, MechanicsDraft, Record<string, string>]>([
    ['nada escolhido', EMPTY_MECHANICS, { effects: 'empty' }],
    [
      'salvaguarda sem dizer qual',
      draft({ ability: '', onSuccess: '' }),
      { 'save.ability': 'ability', 'save.onSuccess': 'onSuccess' },
    ],
    ['metade sem dano', draft({ lines: [] }), { 'save.onSuccess': 'halfWithoutDamage' }],
    [
      'linha vazia',
      draft({ lines: [line({ formula: ' ', damageType: '' })] }),
      { 'effects.0.formula': 'formula.empty', 'effects.0.damageType': 'damageType' },
    ],
    [
      'o que soma',
      draft({ lines: [line({ growth: growth({ add: '1d7' }) })] }),
      { 'effects.0.scaling.add': 'formula.faces' },
    ],
    [
      'cresce demais',
      draft({ lines: [line({ growth: growth({ add: '20d6' }) })] }),
      { 'effects.0.scaling.add': 'formula.grown' },
    ],
    [
      'um nível do truque',
      draft({
        lines: [
          line({ growth: growth({ mode: 'character', at: { '5': '2d10', '11': 'x', '17': '' } }) }),
        ],
      }),
      { 'effects.0.scaling.at.11': 'formula.syntax', 'effects.0.scaling.at.17': 'formula.empty' },
    ],
    ['quantos', projectiles('many'), { 'projectiles.count': 'count' }],
    ['quantos, vazio', projectiles(''), { 'projectiles.count': 'count' }],
    ['quantos, em notação', projectiles('1e1'), { 'projectiles.count': 'count' }],
    ['quantos, hexadecimal', projectiles('0x5'), { 'projectiles.count': 'count' }],
    ['quantos, com sinal', projectiles('+3'), { 'projectiles.count': 'count' }],
    [
      'quantos a mais',
      projectiles('3', { mode: 'slot1', add: '9' }),
      { 'projectiles.scaling.add': 'countGrown' },
    ],
    [
      'dardos sem linha',
      { ...projectiles('3'), gate: 'ranged', lines: [] },
      { projectiles: 'countWithoutLine' },
    ],
  ])('%s', (_, typed, problems) => {
    expect(mechanicsProblems(typed)).toEqual(problems);
  });
});

describe('crescimento e nível', () => {
  it('truque cresce com o personagem, os outros com o espaço, e sem nível vale qualquer um', () => {
    expect(growthModesOf(0)).toEqual(['none', 'character']);
    expect(growthModesOf(1)).toEqual(['none', 'slot1', 'slot2']);
    expect(growthModesOf(null)).toHaveLength(4);
    expect(anyGrowthMisfits(draft(), 3)).toBe(false);
    expect(anyGrowthMisfits(draft(), null)).toBe(false);
    expect(anyGrowthMisfits(draft(), 0)).toBe(true);
    expect(anyGrowthMisfits(null, 0)).toBe(false);
    const darts = { count: '3', growth: draft().lines[0].growth };
    expect(anyGrowthMisfits(draft({ lines: [], projectiles: darts }), 0)).toBe(true);
  });
});

it('o conflito diz que parte da mecânica mudou', () => {
  const changed = (other: MechanicsDraft | null) =>
    changedFields(mechanicsParts(draft()), mechanicsParts(other));
  expect(changed(draft())).toEqual([]);
  expect(changed(draft({ ability: 'CON' }))).toEqual(['mechanicsGate']);
  expect(changed(draft({ lines: [line({ formula: '9d6' })] }))).toEqual(['mechanicsLines']);
  expect(changed(draft({ kept: { repeats: true } }))).toEqual(['mechanicsKept']);
  expect(changed(null)).toEqual(['mechanicsGate', 'mechanicsLines']);
  // The save typed before choosing an attack isn't part of the spell
  expect(
    changedFields(
      mechanicsParts(draft({ gate: 'melee' })),
      mechanicsParts(draft({ gate: 'melee', ability: 'CON' })),
    ),
  ).toEqual([]);
});

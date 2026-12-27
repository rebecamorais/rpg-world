import * as fc from 'fast-check';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parse } from '@shared/dice/parse';
import { evaluate } from '@shared/dice/roll';

import { diceIn } from '../roll-request';
import { readableBody, whiteContrast } from './dice-theme';
import { planLanding, poseOf } from './landing';
import { dot, length, rotate, sub } from './math';
import { type DieKind, dieOf, readUp, relabel } from './polyhedra';
import { MAX_TABLE_DICE, plannedKinds, tableDice } from './table-dice';
import { makeThrow } from './throw';

const SIZES: Record<DieKind, [faces: number, corners: number]> = {
  D4: [4, 4],
  D6: [6, 8],
  D8: [8, 6],
  D10: [10, 12],
  D12: [12, 20],
  D20: [20, 12],
  tens: [10, 12],
  units: [10, 12],
};
const KINDS = Object.keys(SIZES) as DieKind[];
const AREA = { width: 9, depth: 11 };

const roll = (formula: string, mode: 'normal' | 'advantage' = 'normal') =>
  evaluate(parse(formula, { tags: [] }), {
    type: 'free',
    mode,
    resolve: () => ({ value: 0, label: '' }),
  });

describe('polyhedra', () => {
  it.each(KINDS)('%s is a closed solid with every value once', (kind) => {
    const die = dieOf(kind);
    const [faces, corners] = SIZES[kind];
    expect(die.faces).toHaveLength(faces);
    expect(die.corners).toHaveLength(corners);
    // Euler: each edge belongs to two faces
    const edges = die.faces.reduce((sum, f) => sum + f.corners.length, 0) / 2;
    expect(corners - edges + faces).toBe(2);
    expect(new Set(die.readings.map((r) => r.value)).size).toBe(faces);
    // Flat faces
    for (const face of die.faces) {
      for (const n of face.corners) {
        expect(Math.abs(dot(sub(die.corners[n], face.center), face.normal))).toBeLessThan(1e-6);
      }
    }
  });

  it.each(KINDS.filter((k) => k !== 'D4'))('%s: opposite faces share one sum', (kind) => {
    const { readings } = dieOf(kind);
    const sums = readings.map(
      (r) => r.value + readings.find((o) => dot(o.direction, r.direction) < -0.999)!.value,
    );
    expect(new Set(sums).size).toBe(1);
  });
});

describe('landing on a decided value', () => {
  // Every value of every die, over several throws: the number up at the end is the one asked
  it.each(KINDS)('%s lands on each of its values', (kind) => {
    for (let seed = 1; seed <= 6; seed += 1) {
      const thrown = makeThrow([kind], AREA, seed);
      for (const { value } of dieOf(kind).readings) {
        const [landing] = planLanding(thrown, [{ kind, value, kept: true, principal: false }]);
        const { turn, position } = poseOf(thrown, 0, 1, landing);
        const { reading, flatness } = readUp(dieOf(kind), turn);
        expect(reading.value).toBe(value);
        expect(flatness).toBeGreaterThan(0.9999);
        expect(position[1]).toBeCloseTo(landing.height, 4);
      }
    }
  });

  // The number changes place, the solid doesn't: nobody sees a die jump when the answer arrives
  it.each(KINDS)('%s keeps its outline whatever the value', (kind) => {
    const die = dieOf(kind);
    for (const landed of die.readings) {
      for (const { value } of die.readings) {
        const q = relabel(die, landed, value);
        for (const corner of die.corners) {
          const moved = rotate(q, corner);
          expect(die.corners.some((c) => length(sub(c, moved)) < 1e-4)).toBe(true);
        }
      }
    }
  });

  it('a mixed pool lands whole', () => {
    const result = roll('2d20 + 3d6 + 1d100 + 1d4 + 1d8');
    const dice = tableDice(result)!;
    const thrown = makeThrow(
      dice.map((d) => d.kind),
      AREA,
      11,
    );
    const landings = planLanding(thrown, dice);
    dice.forEach((die, i) => {
      const { turn } = poseOf(thrown, i, 1, landings[i]);
      expect(readUp(dieOf(die.kind), turn).reading.value).toBe(die.value);
    });
  });
});

describe('tableDice', () => {
  it('reads a d100 as tens and units, and 100 as 00 and 0', () => {
    const d100 = (value: number) =>
      tableDice({
        parts: [{ kind: 'dice', sign: 1, count: 1, faces: 100, rolls: [value], subtotal: value }],
      })!.map((d) => d.value);
    expect(d100(100)).toEqual([0, 0]);
    expect(d100(7)).toEqual([0, 7]);
    expect(d100(40)).toEqual([40, 0]);
  });

  it('marks the d20 advantage drops, and changes nothing in the roll', async () => {
    await fc.assert(
      fc.property(fc.constantFrom('1d20', '1d20 + 2d6'), (formula) => {
        const result = roll(formula, 'advantage');
        const before = structuredClone(result);
        const [first, second] = tableDice(result)!;
        expect(first.kept).not.toBe(second.kept);
        const kept = first.kept ? first : second;
        expect(kept.value).toBe(Math.max(first.value, second.value));
        expect(result).toEqual(before);
      }),
    );
  });

  // A 1d20 beside 2d20 is the principal die wherever it is written, whatever anyone rolled
  it.each([
    ['1d20 + 1d4', 'normal', [true, false]],
    ['2d20 + 1d20', 'normal', [false, false, true]],
    ['1d20 + 2d20', 'normal', [true, false, false]],
    ['1d100 + 1d20', 'normal', [false, false, true]],
    ['2d20', 'normal', [false, false]],
  ] as const)('%s %s: tells which die is the principal one', (formula, mode, principal) => {
    expect(tableDice(roll(formula, mode))!.map((die) => die.principal)).toEqual(principal);
  });

  it('leaves too many dice, and dice with no solid, to the flat dice', () => {
    expect(tableDice(roll(`${MAX_TABLE_DICE + 1}d6`))).toBeNull();
    expect(tableDice(roll('1d3'))).toBeNull();
    expect(tableDice(roll('1d2 + 1d6'))).toBeNull();
  });
});

describe('plannedKinds', () => {
  // What flies before the answer is what lands: the same dice, in the same order
  it.each([
    ['1d20', 'normal'],
    ['1d20', 'advantage'],
    ['1d20 + 2d6', 'advantage'],
    ['2d20 + 1d4', 'normal'],
    ['2d20 + 1d20', 'normal'],
    ['2d20 + 1d20', 'advantage'],
    ['1d20 + 1d20', 'normal'],
    ['2d6 + 1d8', 'normal'],
    ['1d100 + 1d12', 'normal'],
  ] as const)('%s %s: the dice the engine rolls', (formula, mode) => {
    const landed = tableDice(roll(formula, mode))!.map((die) => die.kind);
    expect(plannedKinds(diceIn(formula), mode)).toEqual(landed);
  });

  it('doubles the dice of a critical, like the engine', () => {
    const result = evaluate(parse('2d6 + 1d4 + 3', { tags: [] }), {
      type: 'damage',
      mode: 'critical',
      resolve: () => ({ value: 0, label: '' }),
    });
    expect(plannedKinds(diceIn('2d6 + 1d4 + 3'), 'critical')).toEqual(
      tableDice(result)!.map((die) => die.kind),
    );
  });

  it('too many dice, dice with no solid and no dice stay flat', () => {
    expect(plannedKinds(diceIn('13d6'), 'normal')).toBeNull();
    expect(plannedKinds(diceIn('7d6'), 'critical')).toBeNull();
    expect(plannedKinds(diceIn('1d3'), 'normal')).toBeNull();
    expect(plannedKinds(diceIn('1 + 3'), 'normal')).toBeNull();
  });
});

describe('readableBody', () => {
  // Any color a player may come to pick
  it('keeps white numbers readable on every color', async () => {
    const channel = fc.integer({ min: 0, max: 255 });
    await fc.assert(
      fc.property(fc.tuple(channel, channel, channel), (color) => {
        expect(whiteContrast(readableBody(color))).toBeGreaterThanOrEqual(9);
      }),
    );
  });
});

it('the drawing never reaches for the random source of the results', () => {
  for (const file of readdirSync(import.meta.dirname)) {
    if (file.includes('.test.')) continue;
    expect(readFileSync(join(import.meta.dirname, file), 'utf-8')).not.toMatch(/dice\/random/);
  }
});

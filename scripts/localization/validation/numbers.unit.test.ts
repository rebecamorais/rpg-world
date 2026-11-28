import { describe, expect, it } from 'vitest';

import type { UnitPolicy, UnitResult } from '../core/contracts';
import { checkNumbers, checkVerbatim, numbersOf } from './numbers';

// A toy policy: "N feet" → "N*0.3 meters"; "N furlongs" needs a person.
const toyPolicy: UnitPolicy = {
  version: 'toy/1',
  unconverted: /\d\s*(?:pés|feet)\b/i,
  convert(source: string): UnitResult {
    const result: UnitResult = {
      text: source,
      conversions: [],
      manual: [],
      values: [],
      policy: 'toy/1',
    };
    result.text = source.replace(/(\d+) feet/g, (whole, n: string) => {
      const value = Math.round(Number(n) * 3) / 10;
      result.conversions.push({ from: whole, unit: 'foot' });
      result.values.push(value);
      return `${value} meters`;
    });
    for (const m of source.matchAll(/\d+ furlongs/g))
      result.manual.push({ text: m[0], reason: 'no rule' });
    return result;
  },
};
const DICE = /\b\d*d\d+\b/gi;
const opts = { ignore: [/\{@[^{}]*\}/g, DICE], units: toyPolicy };
const checks = (source: string, target: string) =>
  checkNumbers(source, target, opts).map((i) => `${i.check}:${i.severity}`);

describe('numbersOf', () => {
  it('reads decimal comma and point alike, and thousands separators', () => {
    expect(numbersOf('1,5 metro, 1.000 pés, 2.5 m, 1,000 ft', [])).toEqual([1.5, 2.5, 1000, 1000]);
  });

  it('skips ignored spans', () => {
    expect(numbersOf('take {@damage 2d6} or 1d8 plus 3', opts.ignore)).toEqual([3]);
  });
});

describe('checkVerbatim (dice)', () => {
  const dice = [{ name: 'dice', pattern: DICE }];

  it('d20 turned into 1d20 is an error', () => {
    expect(checkVerbatim('roll a d20', 'role um 1d20', dice).map((i) => i.check)).toEqual(['dice']);
  });

  it('the same dice in another order pass', () => {
    expect(checkVerbatim('2d6 then 1d8', '1d8 e depois 2d6', dice)).toEqual([]);
  });
});

describe('checkNumbers', () => {
  it('the same numbers, converted measures included, pass', () => {
    expect(checks('level 3, within 30 feet', 'nível 3, a até 9 metros')).toEqual([]);
  });

  it('a number outside measures that changed is an error', () => {
    expect(checks('for 10 minutes', 'por 1 minuto')).toEqual(['numbers:error']);
  });

  it('a measure not converted is a units error', () => {
    expect(checks('within 30 feet', 'a até 30 metros')).toEqual(['units:error']);
    expect(checks('within 30 feet', 'a até 30 pés')).toEqual(['units:error', 'units:error']);
  });

  it('a measure converted twice is a units error', () => {
    expect(checks('within 30 feet', 'a até 2,7 metros')).toEqual(['units:error']);
  });

  it('the converted number with the source unit kept is an error', () => {
    expect(checks('within 30 feet', 'a até 9 pés')).toEqual(['units:error']);
  });

  it('an expression the policy does not convert turns the comparison into warnings', () => {
    expect(checks('3 furlongs away', 'a 600 metros')).toEqual([
      'units-manual:warning',
      'numbers:warning',
    ]);
  });

  it('a number written as a word on one side and as digits on the other passes, counted', () => {
    const words = {
      source: { one: 1, five: 5, fifth: 5 },
      target: { um: 1, uma: 1, cinco: 5, quinto: 5 },
    };
    const run = (source: string, target: string) =>
      checkNumbers(source, target, { ignore: [], numberWords: words }).map((i) => i.check);
    expect(run('above the fifth', 'acima do 5º')).toEqual([]);
    expect(run('one day later', '1 dia depois')).toEqual([]);
    expect(run('at 5th level', 'no quinto nível')).toEqual([]);
    // the word explains one occurrence, not two
    expect(run('one day later', '1 dia e 1 hora depois')).toEqual(['numbers']);
    // a number that is simply gone is still an error
    expect(run('at 5th level, twice', 'duas vezes')).toEqual(['numbers']);
  });

  it('without a policy the numbers must be the same', () => {
    expect(
      checkNumbers('within 30 feet', 'a até 9 metros', { ignore: [] }).map((i) => i.check),
    ).toEqual(['numbers']);
  });
});

import { describe, expect, it } from 'vitest';

import { compareWithBaseline, formatComparison } from './mutation-check';

const scored = (score: number | null) => ({
  killed: 0,
  survived: 0,
  timeout: 0,
  noCoverage: 0,
  score,
});

describe('compareWithBaseline', () => {
  it('passes when every module keeps its score', () => {
    const result = compareWithBaseline({ a: scored(90) }, { a: scored(90) });

    expect(result.ok).toBe(true);
    expect(result.dropped).toEqual([]);
  });

  it('tolerates a drop of up to 2 points', () => {
    const result = compareWithBaseline({ a: scored(90) }, { a: scored(88) });

    expect(result.ok).toBe(true);
  });

  it('fails when a module drops more than 2 points', () => {
    const result = compareWithBaseline(
      { a: scored(90), b: scored(80) },
      { a: scored(87.9), b: scored(80) },
    );

    expect(result.ok).toBe(false);
    expect(result.dropped).toEqual([{ module: 'a', before: 90, after: 87.9 }]);
  });

  it('fails when a module is not in the baseline yet', () => {
    const result = compareWithBaseline({ a: scored(90) }, { a: scored(90), b: scored(100) });

    expect(result.ok).toBe(false);
    expect(result.added).toEqual([{ module: 'b', after: 100 }]);
  });

  it('ignores modules that are gone and modules without mutants', () => {
    const result = compareWithBaseline(
      { a: scored(90), gone: scored(50), empty: scored(null) },
      { a: scored(90), empty: scored(null), newEmpty: scored(null) },
    );

    expect(result.ok).toBe(true);
    expect(result.added).toEqual([]);
  });

  it('fails when a module with a score is left with no mutants to count', () => {
    const result = compareWithBaseline({ a: scored(90) }, { a: scored(null) });

    expect(result.ok).toBe(false);
    expect(result.dropped).toEqual([{ module: 'a', before: 90, after: null }]);
  });

  it('lists the modules that went up, so the baseline can follow', () => {
    const result = compareWithBaseline({ a: scored(80) }, { a: scored(85) });

    expect(result.ok).toBe(true);
    expect(result.raised).toEqual([{ module: 'a', before: 80, after: 85 }]);
  });
});

describe('formatComparison', () => {
  it('names each failing module and how to update the baseline', () => {
    const text = formatComparison(
      compareWithBaseline({ a: scored(90) }, { a: scored(80), b: scored(70) }),
    );

    expect(text).toContain('a');
    expect(text).toContain('90 → 80');
    expect(text).toContain('b');
    expect(text).toContain('npm run test:mutation:baseline');
  });

  it('says so when nothing dropped', () => {
    expect(formatComparison(compareWithBaseline({ a: scored(90) }, { a: scored(90) }))).toContain(
      'No module dropped',
    );
  });
});

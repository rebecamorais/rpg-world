import { faceSource } from '@tests/helpers/dice-random';
import { describe, expect, it } from 'vitest';

import { DiceError } from './errors';
import { parse } from './parse';
import { type TagResolver, evaluate } from './roll';

const TAGS = ['DEX', 'PROF', 'STR'];
const VALUES: Record<string, number> = { DEX: 3, PROF: 2, STR: -1 };
const resolve: TagResolver = (tag) => ({ value: VALUES[tag], label: `ability.${tag}` });
const read = (text: string) => parse(text, { tags: TAGS });

/** The DiceError a call throws; fails when it does not throw one. */
const refusal = (call: () => unknown) => {
  try {
    call();
  } catch (error) {
    if (error instanceof DiceError) return error;
    throw error;
  }
  throw new Error('no DiceError');
};

describe('evaluate: partes com nome e total', () => {
  it('cada termo vira uma parte com sinal, e o total é a soma', () => {
    const result = evaluate(read('2d6 + DEX - 2 - STR'), {
      type: 'free',
      resolve,
      random: faceSource(4, 5),
    });
    expect(result.parts).toEqual([
      { kind: 'dice', sign: 1, count: 2, faces: 6, rolls: [4, 5], subtotal: 9 },
      { kind: 'tag', sign: 1, tag: 'DEX', label: 'ability.DEX', value: 3 },
      { kind: 'number', sign: -1, value: 2 },
      { kind: 'tag', sign: -1, tag: 'STR', label: 'ability.STR', value: -1 },
    ]);
    expect(result.total).toBe(9 + 3 - 2 + 1);
  });

  it('o motor não corta o total negativo', () => {
    const result = evaluate(read('1d4 - 3'), { type: 'free', resolve, random: faceSource(1) });
    expect(result.total).toBe(-2);
  });

  it('o primeiro termo negativo subtrai', () => {
    expect(evaluate(read('-1d4 + 3'), { type: 'free', resolve, random: faceSource(4) }).total).toBe(
      -1,
    );
  });

  it('rola os dados na ordem da fórmula', () => {
    const result = evaluate(read('1d8 + 2d4'), {
      type: 'free',
      resolve,
      random: faceSource(7, 1, 3),
    });
    expect(result.parts.map((part) => (part.kind === 'dice' ? part.rolls : null))).toEqual([
      [7],
      [1, 3],
    ]);
  });
});

describe('evaluate: uma tag que não resolve nunca vale 0', () => {
  it('resolve que lança vira unknown-tag, sem rolar', () => {
    const random = faceSource();
    const error = refusal(() =>
      evaluate(read('1d6 + DEX'), {
        type: 'free',
        resolve: () => {
          throw new Error('no sheet');
        },
        random,
      }),
    );
    expect(error.code).toBe('unknown-tag');
    expect(error.details.tag).toBe('DEX');
    expect(random.remaining()).toBe(0);
  });

  it.each([undefined, Number.NaN, Number.POSITIVE_INFINITY, 1.5, '3'])(
    'resolve que devolve %j vira unknown-tag',
    (value) => {
      const error = refusal(() =>
        evaluate(read('DEX'), {
          type: 'free',
          resolve: () => ({ value: value as number, label: 'x' }),
          random: faceSource(),
        }),
      );
      expect(error.code).toBe('unknown-tag');
    },
  );

  it('um DiceError do resolve passa como está', () => {
    const error = refusal(() =>
      evaluate(read('DEX'), {
        type: 'free',
        resolve: () => {
          throw new DiceError('unknown-tag', { tag: 'DEX', position: 0 });
        },
        random: faceSource(),
      }),
    );
    expect(error.details.position).toBe(0);
  });
});

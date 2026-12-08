import { formula } from '@tests/helpers/dice-arbitraries';
import { seededSource } from '@tests/helpers/dice-random';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { Formula } from './parse';
import { type TagResolver, evaluate } from './roll';

const VALUES: Record<string, number> = { DEX: 3, PROF: 2, STR: -1, LEVEL: 7 };
const resolve: TagResolver = (tag) => ({ value: VALUES[tag], label: tag });
const seed = () => fc.integer({ min: 1, max: 2 ** 31 - 1 });

/** The lowest and the highest total a formula can give. */
const bounds = ({ terms }: Formula) =>
  terms.reduce(
    ([low, high], term) => {
      const [a, b] =
        term.kind === 'dice'
          ? [term.count, term.count * term.faces]
          : term.kind === 'number'
            ? [term.value, term.value]
            : [VALUES[term.tag], VALUES[term.tag]];
      return term.sign === 1 ? [low + a, high + b] : [low - b, high - a];
    },
    [0, 0],
  );

describe('evaluate: propriedades', () => {
  it('o total é a soma das partes com sinal, e cada dado fica em 1..faces', () => {
    fc.assert(
      fc.property(formula(), seed(), (f, s) => {
        const result = evaluate(f, { type: 'free', resolve, random: seededSource(s) });
        expect(result.parts).toHaveLength(f.terms.length);
        let sum = 0;
        for (const part of result.parts) {
          if (part.kind === 'dice') {
            expect(part.rolls).toHaveLength(part.count);
            for (const face of part.rolls) {
              expect(face).toBeGreaterThanOrEqual(1);
              expect(face).toBeLessThanOrEqual(part.faces);
            }
            expect(part.subtotal).toBe(part.rolls.reduce((a, b) => a + b, 0));
            sum += part.sign * part.subtotal;
          } else {
            sum += part.sign * part.value;
          }
        }
        expect(result.total).toBe(sum);
      }),
    );
  });

  it('o mínimo e o máximo da fórmula limitam o total', () => {
    fc.assert(
      fc.property(formula(), seed(), (f, s) => {
        const [low, high] = bounds(f);
        const { total } = evaluate(f, { type: 'free', resolve, random: seededSource(s) });
        expect(total).toBeGreaterThanOrEqual(low);
        expect(total).toBeLessThanOrEqual(high);
      }),
    );
  });
});

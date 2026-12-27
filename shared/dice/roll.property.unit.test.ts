import { formula } from '@tests/helpers/dice-arbitraries';
import { seededSource } from '@tests/helpers/dice-random';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { type Formula, principalDie } from './parse';
import { type RollMode, type TagResolver, evaluate } from './roll';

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
  it('o total é a soma das partes com sinal, e cada dado fica em 1..faces', async () => {
    await fc.assert(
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

  it('o mínimo e o máximo da fórmula limitam o total', async () => {
    await fc.assert(
      fc.property(formula(), seed(), (f, s) => {
        const [low, high] = bounds(f);
        const { total } = evaluate(f, { type: 'free', resolve, random: seededSource(s) });
        expect(total).toBeGreaterThanOrEqual(low);
        expect(total).toBeLessThanOrEqual(high);
      }),
    );
  });
});

/** A formula with exactly one principal die: `d20` first, then up to 5 other terms. */
const withPrincipal = () =>
  formula({ maxCount: 8 })
    .map(({ terms }) => ({
      terms: [
        { sign: 1 as const, kind: 'dice' as const, count: 1, faces: 20 },
        ...terms.filter((term) => !(term.kind === 'dice' && term.faces === 20)).slice(0, 5),
      ],
    }))
    .filter((f) => principalDie(f) === 0);

describe('evaluate: propriedades das transformações', () => {
  it('com vantagem o d20 que vale é ≥ cada um dos dois; com desvantagem, ≤', async () => {
    await fc.assert(
      fc.property(
        withPrincipal(),
        seed(),
        fc.constantFrom<RollMode>('advantage', 'disadvantage'),
        (f, s, mode) => {
          const result = evaluate(f, { type: 'check', mode, resolve, random: seededSource(s) });
          const part = result.parts[0];
          if (part.kind !== 'dice' || !part.principal) throw new Error('no principal part');
          expect(part.rolls).toHaveLength(2);
          for (const face of part.rolls) {
            if (mode === 'advantage') expect(part.subtotal).toBeGreaterThanOrEqual(face);
            else expect(part.subtotal).toBeLessThanOrEqual(face);
          }
          expect(part.subtotal).toBe(part.rolls[part.principal.kept]);
        },
      ),
    );
  });

  it('o crítico de dano dobra exatamente a contagem de dados e não muda números nem tags', async () => {
    await fc.assert(
      fc.property(formula({ maxCount: 8 }), seed(), (f, s) => {
        const result = evaluate(f, {
          type: 'damage',
          mode: 'critical',
          resolve,
          random: seededSource(s),
        });
        expect(result.parts).toHaveLength(f.terms.length);
        result.parts.forEach((part, index) => {
          const term = f.terms[index];
          expect(part.kind).toBe(term.kind);
          expect(part.sign).toBe(term.sign);
          if (term.kind === 'dice' && part.kind === 'dice') {
            expect(part.count).toBe(term.count * 2);
            expect(part.rolls).toHaveLength(term.count * 2);
            expect(part.faces).toBe(term.faces);
          } else if (term.kind === 'number' && part.kind === 'number') {
            expect(part.value).toBe(term.value);
          } else if (term.kind === 'tag' && part.kind === 'tag') {
            expect(part.value).toBe(VALUES[term.tag]);
          }
        });
      }),
    );
  });

  it('com mínimo, o dado principal nunca fica abaixo de 10', async () => {
    await fc.assert(
      fc.property(
        withPrincipal(),
        seed(),
        fc.constantFrom<RollMode>('normal', 'advantage', 'disadvantage'),
        (f, s, mode) => {
          const result = evaluate(f, {
            type: 'check',
            mode,
            resolve,
            minPrincipal: { value: 10, reason: 'test' },
            random: seededSource(s),
          });
          const part = result.parts[0];
          if (part.kind !== 'dice' || !part.principal) throw new Error('no principal part');
          expect(part.subtotal).toBeGreaterThanOrEqual(10);
          expect(part.subtotal).toBe(Math.max(10, part.principal.natural));
        },
      ),
    );
  });
});

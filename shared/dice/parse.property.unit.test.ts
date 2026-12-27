import { DICE_TEST_TAGS, formula, formulaLikeText } from '@tests/helpers/dice-arbitraries';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { DiceError } from './errors';
import { DICE_LIMITS, format, parse } from './parse';

const read = (text: string) => parse(text, { tags: DICE_TEST_TAGS });

/** Parses, or returns the refusal; anything other than a `DiceError` escapes. */
const attempt = (text: string) => {
  try {
    return read(text);
  } catch (error) {
    if (error instanceof DiceError) return error;
    throw error;
  }
};

describe('parse: propriedades', () => {
  it('lê de volta o texto canônico de toda fórmula válida', async () => {
    await fc.assert(
      fc.property(formula(), (f) => {
        expect(read(format(f))).toEqual(f);
      }),
    );
  });

  it('nenhum texto faz o parser lançar outra coisa que DiceError', async () => {
    await fc.assert(
      fc.property(fc.oneof(fc.string({ maxLength: 140 }), formulaLikeText()), (text) => {
        attempt(text);
      }),
    );
  });

  it('toda fórmula aceita respeita os limites', async () => {
    await fc.assert(
      fc.property(fc.oneof(fc.string({ maxLength: 140 }), formulaLikeText()), (text) => {
        const result = attempt(text);
        if (result instanceof DiceError) return;
        expect(text.length).toBeLessThanOrEqual(DICE_LIMITS.maxLength);
        expect(result.terms.length).toBeGreaterThan(0);
        expect(result.terms.length).toBeLessThanOrEqual(DICE_LIMITS.maxTerms);
        let dice = 0;
        for (const term of result.terms) {
          if (term.kind === 'dice') {
            expect(term.count).toBeGreaterThanOrEqual(1);
            expect(term.count).toBeLessThanOrEqual(DICE_LIMITS.maxDiceInTerm);
            dice += term.count;
          }
          if (term.kind === 'number') expect(term.value).toBeLessThanOrEqual(DICE_LIMITS.maxNumber);
          if (term.kind === 'tag') expect(DICE_TEST_TAGS).toContain(term.tag);
        }
        expect(dice).toBeLessThanOrEqual(DICE_LIMITS.maxDice);
      }),
    );
  });
});

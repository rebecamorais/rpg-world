import * as fc from 'fast-check';

import { DICE_FACES, DICE_LIMITS, type Formula, type Term } from '@shared/dice/parse';

/*
 * Generators for property tests of the dice engine (fast-check), apart from the D&D ones
 * (`dnd5e-arbitraries.ts`): the engine knows no system, not even in its tests. The fixed seed and
 * the number of runs come from `test/setup-unit.ts`.
 */

/** Tags a test declares to the engine; the engine gives them no meaning. */
export const DICE_TEST_TAGS = ['DEX', 'PROF', 'STR', 'LEVEL'] as const;

const sign = () => fc.constantFrom<1 | -1>(1, -1);

const diceTerm = (maxCount: number) =>
  fc.record({
    sign: sign(),
    kind: fc.constant('dice' as const),
    count: fc.integer({ min: 1, max: maxCount }),
    faces: fc.constantFrom(...DICE_FACES),
  });

const numberTerm = () =>
  fc.record({
    sign: sign(),
    kind: fc.constant('number' as const),
    value: fc.integer({ min: 0, max: DICE_LIMITS.maxNumber }),
  });

const tagTerm = () =>
  fc.record({
    sign: sign(),
    kind: fc.constant('tag' as const),
    tag: fc.constantFrom(...DICE_TEST_TAGS),
  });

/**
 * A formula inside every limit: up to 6 terms of up to 16 dice each, so the text stays under 120
 * characters and the dice under 100. `maxCount` lowers the dice per term.
 */
export const formula = ({ maxCount = 16 }: { maxCount?: number } = {}): fc.Arbitrary<Formula> =>
  fc
    .array(fc.oneof(diceTerm(maxCount), numberTerm(), tagTerm()) as fc.Arbitrary<Term>, {
      minLength: 1,
      maxLength: 6,
    })
    .map((terms) => ({ terms }));

/**
 * Formula-like text, near the grammar: dice, numbers, tags, operators, spaces and a few wrong
 * characters, so the parser sees both accepted and refused text.
 */
export const formulaLikeText = () =>
  fc
    .array(
      fc.constantFrom(
        'd',
        'D',
        '1',
        '2',
        '0',
        '20',
        '100',
        '6',
        '+',
        '-',
        ' ',
        'DEX',
        'PROF',
        'dex',
        'X',
        '(',
        '*',
        '!',
      ),
      { maxLength: 40 },
    )
    .map((parts) => parts.join(''));

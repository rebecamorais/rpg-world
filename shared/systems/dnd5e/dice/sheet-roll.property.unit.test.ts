import { faceSource } from '@tests/helpers/dice-random';
import { level } from '@tests/helpers/dnd5e-arbitraries';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';

import { evaluate } from '@shared/dice/roll';

import { CLASS_IDS } from '../class-match';
import { SKILLS_CATALOG, type SkillKey } from '../constants/skill';
import { EDITIONS } from '../content/editions';
import { type RollSheet, checkDisplay, sheetRoll } from './sheet-roll';

const classes = getClassCatalog();
const score = () => fc.integer({ min: 1, max: 30 });
const SKILL_KEYS = Object.keys(SKILLS_CATALOG) as SkillKey[];

const sheet = (): fc.Arbitrary<RollSheet> =>
  fc.record({
    edition: fc.option(fc.constantFrom(...EDITIONS), { nil: undefined }),
    level: level(),
    classId: fc.option(fc.constantFrom(...CLASS_IDS), { nil: null }),
    attributes: fc.record({
      STR: score(),
      DEX: score(),
      CON: score(),
      INT: score(),
      WIS: score(),
      CHA: score(),
    }),
    savingThrowProficiencies: fc.dictionary(
      fc.constantFrom('STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'),
      fc.boolean(),
    ),
    skills: fc.dictionary(
      fc.constantFrom(...SKILL_KEYS),
      fc.record({ isProficient: fc.boolean(), expertise: fc.boolean() }),
    ),
    initiative: fc.integer({ min: -5, max: 15 }),
    actions: fc.constant([]),
    hiddenActions: fc.constant([]),
    spellSlotLevels: fc.constant([]),
  }) as fc.Arbitrary<RollSheet>;

const what = () =>
  fc.oneof(
    fc.constant('initiative'),
    fc.constantFrom('STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA').map((a) => `save:${a}`),
    fc.constantFrom('STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA').map((a) => `check:${a}`),
    fc.constantFrom(...SKILL_KEYS).map((s) => `skill:${s.toLowerCase().replaceAll('_', '-')}`),
  );

describe('checkDisplay (propriedade)', () => {
  it('o d20 fixo em 10 menos 10 é o total que a tela mostra', async () => {
    await fc.assert(
      fc.property(sheet(), what(), (rollSheet, rolled) => {
        const prepared = sheetRoll(rollSheet, rolled, { classes });
        const result = evaluate(prepared.formula, {
          type: prepared.type,
          resolve: prepared.resolve,
          random: faceSource(10),
          ...(prepared.minPrincipal && { minPrincipal: prepared.minPrincipal }),
        });
        expect(result.total - 10).toBe(checkDisplay(rollSheet, rolled, { classes }).total);
      }),
    );
  });
});

import { level } from '@tests/helpers/dnd5e-arbitraries';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { SKILL_KEYS } from '../constants/skill';
import { EDITIONS } from '../content/editions';
import { type CheckRequest, checkBonus } from './check-rules';

// Every feature the rules read, at its level in either SRD
const RULE_FEATURES = [
  { id: 'jack-of-all-trades', level: 2 },
  { id: 'champion', level: 3 },
  { id: 'remarkable-athlete', level: 7 },
  { id: 'reliable-talent', level: 7 },
  { id: 'reliable-talent', level: 11 },
  { id: 'superior-critical', level: 15 },
];

const ABILITIES = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const;

const request = (): fc.Arbitrary<CheckRequest> =>
  fc
    .record({
      edition: fc.constantFrom(...EDITIONS, undefined),
      level: level(),
      features: fc.subarray(RULE_FEATURES),
      halfProficiency: fc.option(
        fc.record({ 'jack-of-all-trades': fc.boolean(), 'remarkable-athlete': fc.boolean() }),
        { nil: undefined },
      ),
      skill: fc.constantFrom(...SKILL_KEYS),
      ability: fc.constantFrom(...ABILITIES),
      score: fc.integer({ min: 1, max: 30 }),
      proficient: fc.boolean(),
      expertise: fc.boolean(),
      kind: fc.constantFrom('skill', 'tool', 'ability', 'save', 'initiative' as const),
    })
    .map(({ kind, skill, ability, score, proficient, expertise, ...context }): CheckRequest => {
      if (kind === 'skill') return { ...context, kind, skill, score, proficient, expertise };
      if (kind === 'tool') return { ...context, kind, ability, score, proficient, expertise };
      if (kind === 'ability') return { ...context, kind, ability, score };
      if (kind === 'save') return { ...context, kind, ability, score, proficient };
      return { ...context, kind, initiative: score - 10 };
    });

describe('checkBonus: propriedades', () => {
  it('o total é a soma das partes', async () => {
    await fc.assert(
      fc.property(request(), (r) => {
        const { parts, total } = checkBonus(r);
        expect(total).toBe(parts.reduce((sum, part) => sum + part.value, 0));
      }),
    );
  });

  it('meia proficiência no máximo uma, nunca em salvaguarda, iniciativa ou teste com proficiência', async () => {
    await fc.assert(
      fc.property(request(), (r) => {
        const half = checkBonus(r).parts.filter((part) => part.source === 'half-proficiency');
        expect(half.length).toBeLessThanOrEqual(1);
        const proficient = 'proficient' in r && r.proficient && r.kind !== 'save';
        if (r.kind === 'save' || r.kind === 'initiative' || proficient) expect(half).toEqual([]);
      }),
    );
  });

  it('o Talento Confiável só vem com proficiência de perícia ou ferramenta', async () => {
    await fc.assert(
      fc.property(request(), (r) => {
        const { minPrincipal } = checkBonus(r);
        if (minPrincipal) {
          expect(r.kind === 'skill' || r.kind === 'tool').toBe(true);
          expect('proficient' in r && r.proficient).toBe(true);
          expect(minPrincipal).toEqual({ value: 10, reason: 'reliable-talent' });
        }
      }),
    );
  });
});

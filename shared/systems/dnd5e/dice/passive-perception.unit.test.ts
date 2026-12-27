import { level } from '@tests/helpers/dnd5e-arbitraries';
import * as fc from 'fast-check';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { calculatePassivePerception } from '../calculations';
import type { ClassData } from '../content/class.schema';
import type { Edition } from '../content/editions';
import { passivePerception } from './passive-perception';

const SOURCE: Record<Edition, string> = { '2014': 'srd-5.1', '2024': 'srd-5.2' };
const featuresOf = (edition: Edition, id: string) => {
  const classes = JSON.parse(
    readFileSync(path.join(process.cwd(), `content/dnd5e/${SOURCE[edition]}/classes.json`), 'utf8'),
  ) as ClassData[];
  const found = classes.find((c) => c.id === id)!;
  return [...found.features, ...found.subclasses[0].features];
};

describe('passivePerception: a regra da edição', () => {
  for (const edition of ['2014', '2024'] as const) {
    it(`${edition}: Bardo sem proficiência em Percepção ganha a meia proficiência`, () => {
      const bard = featuresOf(edition, 'bard');
      // SAB 14 (+2), nível 5 (+3, metade 1)
      const input = { edition, level: 5, features: bard, wis: 14, proficient: false };
      expect(passivePerception(input)).toBe(10 + 2 + 1);
      expect(calculatePassivePerception(14, 5, false)).toBe(10 + 2);
    });

    it(`${edition}: Bardo com a opção desligada fica como hoje`, () => {
      const input = {
        edition,
        level: 5,
        features: featuresOf(edition, 'bard'),
        wis: 14,
        proficient: false,
        halfProficiency: { 'jack-of-all-trades': false },
      };
      expect(passivePerception(input)).toBe(calculatePassivePerception(14, 5, false));
    });

    it(`${edition}: Campeão não ganha nada (Percepção é SAB)`, () => {
      const input = {
        edition,
        level: 20,
        features: featuresOf(edition, 'fighter'),
        wis: 12,
        proficient: false,
      };
      expect(passivePerception(input)).toBe(calculatePassivePerception(12, 20, false));
    });

    it(`${edition}: Ladino com especialização fica igual a hoje, sem Talento Confiável`, () => {
      const input = {
        edition,
        level: 20,
        features: featuresOf(edition, 'rogue'),
        wis: 8,
        proficient: true,
        expertise: true,
      };
      expect(passivePerception(input)).toBe(calculatePassivePerception(8, 20, true, true));
      expect(passivePerception(input)).toBe(10 - 1 + 12);
    });
  }

  it('edição ausente segue 2014', () => {
    const input = { level: 5, features: featuresOf('2014', 'bard'), wis: 10, proficient: false };
    expect(passivePerception(input)).toBe(11);
  });

  it('sem meia proficiência, a função nova é igual à da ficha para qualquer ficha', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom<Edition | undefined>('2014', '2024', undefined),
        level(),
        fc.integer({ min: 1, max: 30 }),
        fc.boolean(),
        fc.boolean(),
        fc.constantFrom('fighter', 'rogue', 'wizard', 'cleric'),
        (edition, lvl, wis, proficient, expertise, classId) => {
          const features = featuresOf(edition ?? '2014', classId);
          expect(
            passivePerception({ edition, level: lvl, features, wis, proficient, expertise }),
          ).toBe(calculatePassivePerception(wis, lvl, proficient, expertise));
        },
      ),
    );
  });
});

/*
 * The sheet does not change in this issue: what it shows still comes from
 * calculatePassivePerception, in every place that showed it before.
 */
describe('a ficha segue com calculatePassivePerception', () => {
  it.each([
    'src/frontend/components/character/stats/CombatStatsSection.tsx',
    'src/frontend/components/character/stats/VitalsBar.tsx',
    'src/backend/contexts/combat/domain/gm-row.ts',
    'src/backend/contexts/parties/domain/role-play-card.ts',
  ])('%s', (file) => {
    const text = readFileSync(path.join(process.cwd(), file), 'utf8');
    expect(text).toContain('calculatePassivePerception(');
    expect(text).not.toMatch(/(?<!\w)passivePerception\(/);
  });
});

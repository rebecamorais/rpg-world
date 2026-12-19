import { describe, expect, it } from 'vitest';

import {
  calculatePassiveInsight,
  calculatePassivePerception,
  getModifier,
} from '@shared/systems/dnd5e/calculations';

import { buildDemoData } from './build';

// The demo sheets must show the numbers the real sheet shows: the same shared rules, for every
// hero, level and edition-neutral input the demo carries.
describe('demo numbers follow the shared rules', () => {
  const data = buildDemoData('en');
  const characters = Object.values(data.characters);

  it.each(characters.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const perception = c.skills.PERCEPTION;
    const insight = c.skills.INSIGHT;
    expect(c.initiative).toBe(getModifier(c.attributes.DEX));
    expect(c.passivePerception).toBe(
      calculatePassivePerception(
        c.attributes.WIS,
        c.level,
        perception?.isProficient ?? false,
        perception?.expertise ?? false,
      ),
    );
    const card = data.party.gm?.rolePlay.find((r) => r.characterId === c.id);
    if (card) {
      expect(card.passivePerception).toBe(c.passivePerception);
      expect(card.passiveInsight).toBe(
        calculatePassiveInsight(
          c.attributes.WIS,
          c.level,
          insight?.isProficient ?? false,
          insight?.expertise ?? false,
        ),
      );
    }
  });

  it('expertise on a skill reaches the passive scores', () => {
    // Guards the duplication: a sheet with expertise must not be flattened to plain proficiency.
    expect(calculatePassivePerception(14, 5, true, true)).toBe(10 + 2 + 3 * 2);
  });
});

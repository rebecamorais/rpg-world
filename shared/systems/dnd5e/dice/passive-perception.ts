import type { ClassFeature } from '../content/class.schema';
import type { Edition } from '../content/editions';
import { checkBonus } from './check-rules';

/**
 * Passive Perception by the rule of the edition (rolls design, section 4, R4): 10 plus the
 * Perception check, with half proficiency when it applies. Reliable Talent never counts: a passive
 * check rolls no d20. Not shown on the sheet yet, which still uses `calculatePassivePerception`.
 */
export function passivePerception(input: {
  edition?: Edition;
  level: number;
  features: readonly Pick<ClassFeature, 'id' | 'level'>[];
  /** The Wisdom score. */
  wis: number;
  proficient: boolean;
  expertise?: boolean;
  halfProficiency?: Partial<Record<string, boolean>>;
}): number {
  const { total } = checkBonus({
    kind: 'skill',
    skill: 'PERCEPTION',
    edition: input.edition,
    level: input.level,
    features: input.features,
    halfProficiency: input.halfProficiency,
    score: input.wis,
    proficient: input.proficient,
    expertise: input.expertise,
  });
  return 10 + total;
}

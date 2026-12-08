import type { TagResolver } from '@shared/dice/roll';

import { getModifier, getProficiencyBonus } from '../calculations';
import type { AttributeKey } from '../types';

/*
 * The tags a D&D 5e formula may use (rolls design, section 2). Saved formulas hold them, so a tag
 * can't disappear or change meaning: `saved-roll-tags.json` and its test keep that.
 */

const ABILITY_TAGS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const satisfies AttributeKey[];

/** Ability modifiers, the proficiency bonus and the character level. */
export const ROLL_TAGS = [...ABILITY_TAGS, 'PROF', 'LEVEL'] as const;

/** What the tags read from a sheet. */
interface TagSheet {
  level: number;
  attributes: Record<AttributeKey, number>;
}

const isAbility = (tag: string): tag is AttributeKey =>
  (ABILITY_TAGS as readonly string[]).includes(tag);

/**
 * What each tag is worth on a sheet, for the engine. The label is a message key, not text. A tag
 * outside `ROLL_TAGS` throws, and the engine refuses it: it never counts as 0.
 */
export const resolveTag =
  (sheet: TagSheet): TagResolver =>
  (tag) => {
    if (isAbility(tag)) {
      return { value: getModifier(sheet.attributes[tag]), label: `attributes.${tag}` };
    }
    if (tag === 'PROF') {
      return { value: getProficiencyBonus(sheet.level), label: 'characterHeader.proficiencyBonus' };
    }
    if (tag === 'LEVEL') return { value: sheet.level, label: 'characterHeader.level' };
    throw new Error(`not a D&D roll tag: ${tag}`);
  };

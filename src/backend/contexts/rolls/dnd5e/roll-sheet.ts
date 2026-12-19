import type { DnD5eCharacter } from '@backend/contexts/characters/domain/entity/DnD5eCharacter';

import { ATTRIBUTE_KEYS } from '@shared/systems/dnd5e/constants';
import { type RollSheet, rollSheetOf } from '@shared/systems/dnd5e/dice/sheet-roll';
import type { AttributeKey } from '@shared/systems/dnd5e/types';

/** The saved sheet as the system's roll sheet: the same fields the screen's copy has. */
export function rollSheetOfCharacter(character: DnD5eCharacter): RollSheet {
  return rollSheetOf({
    edition: character.edition,
    level: character.level,
    class: character.class,
    subclass: character.subclass,
    classLevels: character.classLevels,
    race: character.race,
    attributes: Object.fromEntries(
      ATTRIBUTE_KEYS.map((key) => [key, character.attributes.get(key)]),
    ) as Record<AttributeKey, number>,
    savingThrowProficiencies: character.savingThrowProficiencies,
    skills: character.skills,
    initiative: character.initiative,
    proficiencies: character.proficiencies,
    classChoices: character.classChoices,
    actions: character.actions,
    hiddenActions: character.hiddenActions,
    spellcastingAbility: character.spellcastingAbility,
    spellAttackBonus: character.spellAttackBonus,
    spellSaveDc: character.spellSaveDc,
    spellSlots: character.spellSlots,
    spellcastingSystem: character.spellcastingSystem,
    spellPoints: character.spellPoints,
    resources: character.resources,
  });
}

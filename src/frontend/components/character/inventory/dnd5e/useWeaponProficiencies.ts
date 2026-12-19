import { useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useClassResources } from '@frontend/hooks/useClassResources';

import { classDefaults } from '@shared/systems/dnd5e/class-defaults';
import { mainClassOf } from '@shared/systems/dnd5e/class-levels';
import { matchSubclass } from '@shared/systems/dnd5e/class-resources';
import { effectiveProficiencies } from '@shared/systems/dnd5e/proficiencies';

/**
 * The loaded sheet's active weapon proficiencies, by id (`simple`, `martial`, a weapon's id...), as
 * the Proficiencies card shows them: what the class gives, minus what was turned off, plus what
 * the player added. The weapon actions add `PROF` only with one of these.
 */
export function useWeaponProficiencies(): string[] {
  const character = useLoadedCharacter();
  const { edition, attributes, proficiencies, classChoices } = character;
  const { classId, level, subclass } = mainClassOf(character);
  const { content } = useClassResources(edition, classId);
  const shown = effectiveProficiencies(proficiencies, {
    defaults: classDefaults(edition, content, attributes),
    content,
    level,
    subclassId: content && matchSubclass(content, subclass),
    classChoices,
  });
  return shown.weapons.flatMap((p) => (p.active && p.id ? [p.id] : []));
}

import { useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useClassResources } from '@frontend/hooks/useClassResources';

import { classBasics } from '@shared/systems/dnd5e/class-defaults';
import { mainClassOf } from '@shared/systems/dnd5e/class-levels';

/**
 * The hit die and saving throws the loaded sheet's class gives it, from the SRD of the sheet's own
 * edition. Null when the sheet follows no class: no edition, a class the player wrote, or the
 * class content still loading.
 */
export function useClassBasics() {
  const character = useLoadedCharacter();
  const { edition } = character;
  const { content } = useClassResources(edition, mainClassOf(character).classId);
  return classBasics(edition, content);
}

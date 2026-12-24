import { useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useProficiencySources } from '@frontend/hooks/dnd5e/useProficiencySources';

import { effectiveProficiencies } from '@shared/systems/dnd5e/proficiencies';

/**
 * The loaded sheet's active weapon proficiencies, by id (`simple`, `martial`, a weapon's id...), as
 * the Proficiencies card shows them: what the classes give, minus what was turned off, plus what
 * the player added. The weapon actions add `PROF` only with one of these.
 */
export function useWeaponProficiencies(): string[] {
  const { proficiencies, classChoices } = useLoadedCharacter();
  const { sources } = useProficiencySources();
  const shown = effectiveProficiencies(proficiencies, { classes: sources, classChoices });
  return shown.weapons.flatMap((p) => (p.active && p.id ? [p.id] : []));
}

import { useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useClassContents } from '@frontend/hooks/useClassResources';

import { classesOf } from '@shared/systems/dnd5e/class-levels';
import { matchSubclass } from '@shared/systems/dnd5e/class-resources';
import { proficiencySources } from '@shared/systems/dnd5e/multiclass-proficiencies';

/**
 * What each class of the loaded sheet gives (proficiencies, languages and picks), the initial one
 * first. While a class loads or when it fails, its entry gives nothing.
 */
export function useProficiencySources() {
  const character = useLoadedCharacter();
  const { edition, attributes } = character;
  const own = classesOf(character);
  const { contents, loading, failed } = useClassContents(
    edition,
    own.map(({ classId }) => classId),
  );
  const classes = own.map(({ level, subclass }, i) => {
    const content = contents[i] ?? null;
    return { content, level, subclassId: content && matchSubclass(content, subclass) };
  });
  return { sources: proficiencySources(edition, classes, attributes), classes, loading, failed };
}

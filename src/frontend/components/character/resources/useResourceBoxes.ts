import { useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useClassContents } from '@frontend/hooks/useClassResources';

import { classesOf } from '@shared/systems/dnd5e/class-levels';
import { listSheetBoxes, matchSubclass, shownBoxes } from '@shared/systems/dnd5e/class-resources';

/**
 * The resource boxes of the loaded sheet. Each class's come once the sheet has an edition and a
 * listed class; the player's own are always there. `all` also has the hidden ones, for the
 * settings. `content` and `classId` are the initial class's; `classes` has each with its level.
 */
export function useResourceBoxes() {
  const character = useLoadedCharacter();
  const own = classesOf(character);
  const { contents } = useClassContents(
    character.edition,
    own.map(({ classId }) => classId),
  );
  const classes = own.map(({ level, subclass }, i) => {
    const content = contents[i] ?? null;
    return { content, level, subclassId: content && matchSubclass(content, subclass) };
  });
  const all = listSheetBoxes(classes, {
    edition: character.edition,
    attributes: character.attributes,
    state: character.resources,
  });

  return {
    boxes: shownBoxes(all),
    all,
    classes,
    content: classes[0].content,
    classId: own[0].classId,
  };
}

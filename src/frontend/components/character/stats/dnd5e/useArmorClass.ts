import { useMemo } from 'react';

import { useCharacterMeta, useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useClassResources } from '@frontend/hooks/useClassResources';
import { useInventory } from '@frontend/hooks/useInventory';

import { sheetArmorClass, sheetClassId } from '@shared/systems/dnd5e/sheet-armor-class';

/**
 * The AC of the sheet on screen, unsaved edits included: the number in force and where it comes
 * from, by the same `sheetArmorClass` the combat uses on the server.
 */
export function useArmorClass() {
  const character = useLoadedCharacter();
  const { id } = useCharacterMeta();
  // A damaged class (not text) has no formula: the AC says it can't read the sheet
  const classId = sheetClassId(character.class);
  const { content, loading: classLoading } = useClassResources(
    character.edition ?? '2014',
    classId,
  );
  const { inventory, failed: itemsFailed, refetch } = useInventory(id);

  const armorClass = useMemo(
    () =>
      sheetArmorClass(character, {
        items: inventory?.items ?? null,
        content,
        classUnknown: classId !== null && content === null,
      }),
    [character, inventory, content, classId],
  );

  const { calculated } = armorClass;
  const reason = calculated.known ? null : calculated.reason;
  const loading =
    (reason === 'items-unknown' && !itemsFailed) || (reason === 'class-unknown' && classLoading);

  return {
    ...armorClass,
    /** The calculation is only waiting for data: not the same as having no answer. */
    loading,
    reloadItems: () => void refetch(),
    /** An equipped item's name, or its id in the book when it left the catalog. */
    itemName: (ref: string) =>
      inventory?.items.find((entry) => entry.ref === ref)?.item?.name ??
      ref.slice(ref.lastIndexOf(':') + 1),
  };
}

export type ArmorClassView = ReturnType<typeof useArmorClass>;

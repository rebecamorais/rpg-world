import { useMemo } from 'react';

import { useCharacterMeta, useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useClassResources } from '@frontend/hooks/useClassResources';
import { useInventory } from '@frontend/hooks/useInventory';

import {
  type SheetArmorClass,
  sheetArmorClass,
  sheetClassId,
} from '@shared/systems/dnd5e/sheet-armor-class';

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

  const armorClass = useMemo((): SheetArmorClass => {
    try {
      return sheetArmorClass(character, {
        // Each entry by its own id: two "+1 Armor" of different armors are two items
        items:
          inventory?.items.map(({ id, equipped, item }) => ({ ref: id, equipped, item })) ?? null,
        content,
        classUnknown: classId !== null && content === null,
      });
    } catch (error) {
      // Data no rule expects (a damaged save, an item of an older shape): an unknown AC, not a
      // broken sheet. A typed AC is still the typed number
      console.error('Failed to calculate the AC:', error);
      const automatic = character.acAutomatic === true;
      return {
        automatic,
        value: automatic ? null : character.ac,
        calculated: { known: false, reason: 'unreadable-sheet', refs: [] },
        untrained: [],
      };
    }
  }, [character, inventory, content, classId]);

  const { calculated } = armorClass;
  const reason = calculated.known ? null : calculated.reason;
  const loading =
    (reason === 'items-unknown' && !itemsFailed) || (reason === 'class-unknown' && classLoading);

  return {
    ...armorClass,
    /** The calculation is only waiting for data: not the same as having no answer. */
    loading,
    reloadItems: () => void refetch(),
    /**
     * An entry's item name (the calculation names entries by id), or its id in the book when it
     * left the catalog.
     */
    itemName: (entryId: string) => {
      const entry = inventory?.items.find(({ id }) => id === entryId);
      return entry?.item?.name ?? entry?.ref.slice(entry.ref.lastIndexOf(':') + 1) ?? entryId;
    },
  };
}

export type ArmorClassView = ReturnType<typeof useArmorClass>;

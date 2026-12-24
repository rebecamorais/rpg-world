import { useMemo } from 'react';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import {
  useCharacterActions,
  useCharacterMeta,
  useCharacterState,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { useClassContents } from '@frontend/hooks/useClassResources';

import { classesOf } from '@shared/systems/dnd5e/class-levels';
import {
  keepPactTogether,
  pactContentOf,
  pactRowOf,
  pactSlotsOf,
  rejoinPactSlots,
  separatePactSlots,
} from '@shared/systems/dnd5e/pact-slots';

/** The loaded sheet's pact slots, and the content of the class they come from. */
export function usePactSlots() {
  const character = useLoadedCharacter();
  const { contents, loading } = useClassContents(
    character.edition,
    classesOf(character).map(({ classId }) => classId),
  );
  const content = pactContentOf(contents);
  const pact = useMemo(() => pactSlotsOf(character, content), [character, content]);
  return { pact, content, loading };
}

/**
 * Moving the pact slots to a row of their own and back. It writes two fields that only make sense
 * together, so it is one save against the sheet's revision (`saveChecked`): all of it or nothing,
 * and refused on a copy older than another device's answer. Not left in the draft: spending a slot
 * and resting read the saved sheet, and must find the same rows as the screen. It waits for the
 * draft (`blocked`): a pending edit started from the older rows.
 */
export function usePactSeparation() {
  const { saveChecked } = useCharacterActions();
  const { isDirty } = useCharacterState();
  const { isChanging = false, conflict = false } = useCharacterMeta();
  const character = useLoadedCharacter();
  const { pact, content } = usePactSlots();
  const t = useTranslations('magicSystem');
  const tRest = useTranslations('restChecklist');

  const keep = async () => {
    await saveChecked(keepPactTogether(content), () => void keep());
  };
  const rejoin = async (options?: { hadRow: boolean }) => {
    await saveChecked(rejoinPactSlots(content, options), () => void rejoin(options));
  };
  const separate = async () => {
    // Read on the copy the save starts from, which may be newer than this render
    let hadRow = false;
    const result = await saveChecked(
      (sheet) => {
        const before = pactSlotsOf(sheet, content);
        hadRow = before !== null && pactRowOf(sheet, before) !== null;
        return separatePactSlots(content)(sheet);
      },
      () => void separate(),
    );
    if (result !== 'saved') return;
    toast.success(t('pactSeparated'), {
      action: { label: tRest('undo'), onClick: () => void rejoin({ hadRow }) },
    });
  };

  return {
    pact,
    /** Edits pending: they come first. */
    blocked: isDirty,
    /** Another device changed the sheet: it is read again first. */
    conflict: conflict && !isDirty,
    busy: isChanging,
    /** The ordinary row that would become the pact's. */
    row: pact && pactRowOf(character, pact),
    separate,
    keep,
    rejoin: () => rejoin(),
  };
}

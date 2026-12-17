import { useMemo } from 'react';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import {
  useCharacterActions,
  useCharacterState,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { useCharacterChoices } from '@frontend/hooks/useCharacterChoices';
import { useClassResources } from '@frontend/hooks/useClassResources';

import {
  keepPactTogether,
  pactRowOf,
  pactSlotsOf,
  rejoinPactSlots,
  separatePactSlots,
} from '@shared/systems/dnd5e/pact-slots';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

/** The loaded sheet's pact slots, and the class content they come from. */
export function usePactSlots() {
  const character = useLoadedCharacter();
  const { classOf } = useCharacterChoices();
  const { content, loading } = useClassResources(character.edition, classOf(character.class));
  const pact = useMemo(() => pactSlotsOf(character, content), [character, content]);
  return { pact, content, loading };
}

// saveNow already showed the error and put the server's value back on screen
const ignore = () => {};

/**
 * Moving the pact slots to a row of their own and back. Saved at once, never left in the draft:
 * spending a slot and resting read the saved sheet, and must find the same rows as the screen.
 * Unlike a tap during play this changes the sheet's revision, so the saved copy is read again. For
 * the same reason it waits for the draft (`blocked`): a pending edit started from the older one.
 */
export function usePactSeparation() {
  const { saveNow, reload } = useCharacterActions();
  const { isDirty } = useCharacterState();
  const character = useLoadedCharacter();
  const { pact, content } = usePactSlots();
  const t = useTranslations('magicSystem');
  const tRest = useTranslations('restChecklist');

  const save = async (patch: (sheet: DnD5eCharacter) => Partial<DnD5eCharacter>) => {
    await saveNow(patch);
    await reload?.();
  };

  return {
    pact,
    blocked: isDirty,
    /** The ordinary row that would become the pact's. */
    row: pact && pactRowOf(character, pact),
    separate: async () => {
      const hadRow = pact !== null && pactRowOf(character, pact) !== null;
      try {
        await save(separatePactSlots(content));
      } catch {
        return;
      }
      toast.success(t('pactSeparated'), {
        action: {
          label: tRest('undo'),
          onClick: () => save(rejoinPactSlots(content, { hadRow })).catch(ignore),
        },
      });
    },
    keep: () => save(keepPactTogether(content)).catch(ignore),
    rejoin: () => save(rejoinPactSlots(content)).catch(ignore),
  };
}

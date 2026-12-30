import { ReactElement, ReactNode } from 'react';

import { vi } from 'vitest';

import { CharacterContextProvider, type PlaySave } from '@frontend/context/CharacterContext';
import { FileUploaderProvider } from '@frontend/context/FileUploaderContext';
import type { CheckedSave } from '@frontend/hooks/useCharacter';
import { type DraftPatch, resolvePatch, useDraft } from '@frontend/hooks/useDraft';
import { characterChanges } from '@frontend/lib/character-changes';

import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import { renderWithProviders } from './render';

/**
 * Renders a sheet component with a real draft of `character`, as CharacterProvider would but
 * without fetching. `draft()` returns the character as edited so far; `sentNow(i)` is what the
 * i-th `saveNow` call (the last by default) would send to the server, as CharacterProvider does;
 * `sentChecked(i)`, the same for `saveChecked`.
 * `character` stays the server copy; `update` edits the draft on top of it, as the sheet does.
 */
export function renderWithCharacter(ui: ReactElement, character: DnD5eCharacter) {
  const save = vi.fn(async () => {});
  const saveNow = vi.fn(async (patch: DraftPatch<DnD5eCharacter>): Promise<PlaySave | void> => ({
    base: character,
    fields: resolvePatch(patch, character),
  }));
  const saveChecked = vi.fn(
    async (_patch: DraftPatch<DnD5eCharacter>, _retry?: () => void): Promise<CheckedSave> =>
      'saved',
  );
  const sent = (patch: DraftPatch<DnD5eCharacter>) =>
    characterChanges(character, resolvePatch(patch, character));
  const sentNow = (index = -1) => sent(saveNow.mock.calls.at(index)![0]);
  const sentChecked = (index = -1) => sent(saveChecked.mock.calls.at(index)![0]);
  const latest: {
    draft: DnD5eCharacter | null;
    isDirty: boolean;
    update?: (patch: DraftPatch<DnD5eCharacter>) => void;
  } = {
    draft: character,
    isDirty: false,
  };

  function Harness({ children }: { children: ReactNode }) {
    const { draft, isDirty, update, discard } = useDraft(character);
    latest.draft = draft;
    latest.isDirty = isDirty;
    latest.update = update;
    return (
      <CharacterContextProvider
        state={{ character: draft, isDirty, saved: character }}
        actions={{ update, save, saveNow, saveChecked, discard }}
        meta={{ id: character.id, isLoading: false, isSaving: false, error: null }}
      >
        {children}
      </CharacterContextProvider>
    );
  }

  const result = renderWithProviders(
    <FileUploaderProvider>
      <Harness>{ui}</Harness>
    </FileUploaderProvider>,
  );
  return {
    ...result,
    save,
    saveNow,
    saveChecked,
    sentNow,
    sentChecked,
    draft: () => latest.draft!,
    isDirty: () => latest.isDirty,
    update: (patch: DraftPatch<DnD5eCharacter>) => latest.update!(patch),
  };
}

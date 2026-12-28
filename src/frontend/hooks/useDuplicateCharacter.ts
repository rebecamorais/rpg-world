import { useRouter } from 'next/navigation';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { rpgWorldApi } from '@client';

import { isDemoReadOnly } from '@frontend/demo/transport';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { CHARACTERS_QUERY_KEY } from '@frontend/lib/query-keys';

import { sheetHref } from '@shared/systems/sheet-href';
import type { CharacterSummary } from '@shared/types/character';

/** Same limit as the API's character schema. */
const NAME_MAX = 100;

/** The copy's name, with the original cut where "(copy)" wouldn't fit: a longer one is refused. */
function copyNameOf(name: string, withSuffix: (name: string) => string): string {
  const excess = withSuffix(name).length - NAME_MAX;
  if (excess <= 0) return withSuffix(name);
  // A cut in the middle of an emoji leaves half of it, which the database can't store
  const cut = name.slice(0, name.length - excess).replace(/[\uD800-\uDBFF]$/, '');
  return withSuffix(cut.trimEnd());
}

/** Copies a sheet (sheet, lore and spells; not the avatar) as "<name> (copy)" and opens the copy. */
export function useDuplicateCharacter() {
  const t = useTranslations('characters');
  const queryClient = useQueryClient();
  const router = useRouter();
  const { getErrorMessage } = useErrorMessage();

  return useMutation({
    mutationFn: (character: CharacterSummary) =>
      rpgWorldApi.post<{ id: string }>(`/api/characters/${character.id}/duplicate`, {
        name: copyNameOf(character.name, (name) => t('copyName', { name })),
      }),
    onSuccess: (data, character) => {
      queryClient.invalidateQueries({ queryKey: CHARACTERS_QUERY_KEY });
      toast.success(t('duplicateSuccess'));
      router.push(sheetHref(character.system, data.id));
    },
    // The demo answers a refused write itself (its invite or its toast)
    onError: (error: Error) => {
      if (!isDemoReadOnly(error)) toast.error(getErrorMessage(error));
    },
  });
}

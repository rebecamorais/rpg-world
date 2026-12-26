import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { rpgWorldApi } from '@client';

import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { useSheetSource } from '@frontend/hooks/useSheetSource';

export interface LoreData {
  age?: string;
  height?: string;
  weight?: string;
  eyes?: string;
  skin?: string;
  hair?: string;
  backstory?: string;
  personalityTraits?: string;
  ideals?: string;
  bonds?: string;
  flaws?: string;
  alliesAndEnemies?: string;
  organizations?: string;
  treasure?: string;
}

export function useCharacterLore(
  characterId: string,
  options: { enabled?: boolean } = { enabled: true },
) {
  const queryClient = useQueryClient();
  const { getErrorMessage } = useErrorMessage();
  const { apiPath } = useSheetSource(characterId);

  const query = useQuery({
    queryKey: ['character-lore', characterId],
    queryFn: async () => {
      const data = await rpgWorldApi.get<LoreData>(`${apiPath}/lore`);
      return data;
    },
    enabled: options.enabled && !!characterId,
  });

  const updateMutation = useMutation({
    mutationFn: async (updates: LoreData) => {
      await rpgWorldApi.put(`/api/characters/${characterId}/lore`, updates);
    },
    onSuccess: (_data, updates) => {
      // The save carries only the edited fields
      queryClient.setQueryData<LoreData>(['character-lore', characterId], (lore) => ({
        ...lore,
        ...updates,
      }));
      queryClient.invalidateQueries({ queryKey: ['character-lore', characterId] });
    },
    onError: (err: Error) => {
      toast.error(getErrorMessage(err));
    },
  });

  return {
    lore: query.data,
    isLoading: query.isLoading,
    error: query.error,
    /** Waiting for the connection: nothing is on its way. */
    isPaused: query.isPaused,
    isFetching: query.isFetching,
    refetch: query.refetch,
    updateLore: updateMutation.mutateAsync,
    isSaving: updateMutation.isPending,
  };
}

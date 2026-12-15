import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { rpgWorldApi } from '@client';

import { HOMEBREW_ITEMS_QUERY_KEY } from '@frontend/lib/query-keys';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

const NO_ITEMS: ItemDto[] = [];

/** The signed-in person's homebrew items (not the archived ones), newest change first. */
export function useHomebrewItems({ enabled = true }: { enabled?: boolean } = {}) {
  const query = useQuery<ItemDto[]>({
    queryKey: HOMEBREW_ITEMS_QUERY_KEY,
    queryFn: () => rpgWorldApi.get('/api/homebrew/items'),
    enabled,
  });
  return { list: query.data ?? NO_ITEMS, isLoading: query.isLoading, isError: query.isError };
}

/**
 * Create, edit and archive. An edit reaches every sheet that uses the item, so the backpacks are
 * read again too.
 */
export function useHomebrewItemMutations() {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: HOMEBREW_ITEMS_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
  };
  const create = useMutation({
    mutationFn: (input: unknown) => rpgWorldApi.post<ItemDto>('/api/homebrew/items', input),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: unknown }) =>
      rpgWorldApi.put<ItemDto>(`/api/homebrew/items/${id}`, input),
    // A refused edit (changed elsewhere, archived) also reloads the list: reopening shows the latest
    onSettled: refresh,
  });
  const archive = useMutation({
    mutationFn: (id: string) => rpgWorldApi.delete(`/api/homebrew/items/${id}`),
    onSuccess: refresh,
  });
  return { create, update, archive };
}

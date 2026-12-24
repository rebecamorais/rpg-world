import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { rpgWorldApi } from '@client';

import { HOMEBREW_ITEMS_QUERY_KEY, HOMEBREW_SPELLS_QUERY_KEY } from '@frontend/lib/query-keys';
import type { Spell } from '@frontend/types/spells';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

/**
 * The kinds of homebrew, as the routes and the caches name them. An edit reaches the sheets that
 * use the entry, so their own queries (`sheets`) are read again too.
 */
const KINDS = {
  items: { path: '/api/homebrew/items', key: HOMEBREW_ITEMS_QUERY_KEY, sheets: ['inventory'] },
  spells: {
    path: '/api/homebrew/spells',
    key: HOMEBREW_SPELLS_QUERY_KEY,
    sheets: ['character-spells'],
  },
} as const;

export type HomebrewKindName = keyof typeof KINDS;

type DtoOf = { items: ItemDto; spells: Spell };

const NOTHING: never[] = [];

/** The signed-in person's homebrew of a kind (not the archived ones), newest change first. */
export function useHomebrewList<K extends HomebrewKindName>(
  kind: K,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const { path, key } = KINDS[kind];
  const query = useQuery<DtoOf[K][]>({
    queryKey: key,
    queryFn: () => rpgWorldApi.get(path),
    enabled,
  });
  return {
    list: query.data ?? (NOTHING as DtoOf[K][]),
    isLoading: query.isLoading,
    /** There is an answer, even an empty one. */
    loaded: query.data !== undefined,
    failed: query.data === undefined && (query.isError || query.isPaused),
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}

/** Create, edit (with the version the form loaded) and archive. */
export function useHomebrewMutations<K extends HomebrewKindName>(kind: K) {
  const { path, key, sheets } = KINDS[kind];
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: key });
    queryClient.invalidateQueries({ queryKey: sheets });
  };
  const create = useMutation({
    mutationFn: (input: unknown) => rpgWorldApi.post<DtoOf[K]>(path, input),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: unknown }) =>
      rpgWorldApi.put<DtoOf[K]>(`${path}/${id}`, input),
    // A refused edit (changed elsewhere, archived) also reloads the list: reopening shows the latest
    onSettled: refresh,
  });
  const archive = useMutation({
    mutationFn: (id: string) => rpgWorldApi.delete(`${path}/${id}`),
    onSuccess: refresh,
  });
  /** The list as the server has it now, never the cached one: after an edit it refused. */
  const fetchLatest = () =>
    queryClient.fetchQuery<DtoOf[K][]>({
      queryKey: key,
      queryFn: () => rpgWorldApi.get(path),
      staleTime: 0,
    });
  return { create, update, archive, fetchLatest };
}

import { useMemo } from 'react';

import { useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';

import { rpgWorldApi } from '@client';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

const NO_ITEMS: ItemDto[] = [];

/** Every common item of both books, in the screen's language. The catalog never changes in a session. */
export function useItems() {
  const locale = useLocale();
  const query = useQuery<ItemDto[]>({
    queryKey: ['items', locale],
    queryFn: () => rpgWorldApi.get(`/api/items?locale=${encodeURIComponent(locale)}`),
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
  });

  const list = query.data ?? NO_ITEMS;
  const byKey = useMemo(() => new Map(list.map((i) => [i.key, i])), [list]);

  return {
    byKey,
    list,
    isLoading: query.isLoading,
    /** No catalog to show: not the same as a search with no results. */
    failed: query.data === undefined && (query.isError || query.isPaused),
    isFetching: query.isFetching,
    refetch: query.refetch,
    /** Asked for, with no answer yet of any kind; unlike `isLoading`, false while it retries. */
    awaiting: query.isLoading && query.failureCount === 0,
  };
}

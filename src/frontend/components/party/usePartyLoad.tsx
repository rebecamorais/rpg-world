import { useTranslations } from 'next-intl';

import { LoadError } from '@frontend/components/shared/LoadError';
import { useLoadFailure } from '@frontend/hooks/useLoadFailure';
import type { useParty } from '@frontend/hooks/useParty';

/**
 * What a party page shows in place of itself when the party didn't load for a reason other than
 * "not found"; null otherwise.
 */
export function usePartyLoad(query: ReturnType<typeof useParty>) {
  const t = useTranslations('parties.page');
  const load = useLoadFailure({
    failed: query.failed,
    // "Not found" is an answer too: it replaces the error
    loaded: !!query.party || (!query.failed && !query.isFetching && !!query.error),
    isFetching: query.isFetching,
    refetch: query.refetch,
  });
  return load.failed ? <LoadError title={t('loadError')} load={load} /> : null;
}

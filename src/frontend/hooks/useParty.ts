import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { APIError, rpgWorldApi } from '@client';

import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { PARTIES_QUERY_KEY, partyQueryKey } from '@frontend/lib/query-keys';

import type { MemberStatus } from '@backend/contexts/parties/domain/Party';
import type { PartyView } from '@backend/contexts/parties/domain/PartyView';

import type { Edition } from '@shared/systems/dnd5e/content/editions';

const GM_CLAIM_POLL_MS = 20_000;

/** A party page and everything done on it; each change reloads the page and the party list. */
export function useParty(partyId: string) {
  const queryClient = useQueryClient();
  const { getErrorMessage } = useErrorMessage();
  const base = `/api/parties/${partyId}`;

  const query = useQuery({
    queryKey: partyQueryKey(partyId),
    queryFn: () => rpgWorldApi.get<PartyView>(base),
    enabled: !!partyId,
    retry: false,
    // Nobody pushes claim changes: without a GM the page polls, so a request or its approval shows up.
    // After an error (party deleted, member removed) there is nothing to wait for.
    refetchInterval: (q) =>
      q.state.status !== 'error' && q.state.data?.hasGm === false ? GM_CLAIM_POLL_MS : false,
  });

  // A refetch that fails keeps the last party in `query.data`; when the answer was "not found" that
  // party is gone (or the person is out of it), so the page shows the not-found state, not a stale one
  const notFound = query.error instanceof APIError && query.error.status === 404;
  // A malformed link (400) answers the same on every try, so it is "not found" too
  const badLink = query.error instanceof APIError && query.error.status === 400;

  const onSettled = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: partyQueryKey(partyId) }),
      queryClient.invalidateQueries({ queryKey: PARTIES_QUERY_KEY }),
    ]);
  const onError = (err: Error) => toast.error(getErrorMessage(err));
  const options = { onSettled, onError };

  const rename = useMutation({
    mutationFn: (name: string) => rpgWorldApi.patch(base, { name }),
    ...options,
  });
  const setEdition = useMutation({
    mutationFn: (edition: Edition) => rpgWorldApi.patch(base, { edition }),
    ...options,
  });
  const setJournal = useMutation({
    mutationFn: (journalUrl: string | null) => rpgWorldApi.patch(base, { journalUrl }),
    ...options,
  });
  const removeImage = useMutation({
    mutationFn: () => rpgWorldApi.delete(`${base}/image`),
    ...options,
  });
  const remove = useMutation({ mutationFn: () => rpgWorldApi.delete(base), ...options });
  const rotateCode = useMutation({
    mutationFn: () => rpgWorldApi.post<{ code: string }>(`${base}/invite-code`),
    ...options,
  });
  const invite = useMutation({
    mutationFn: async (username: string) => {
      const { status } = await rpgWorldApi.post<{ status: MemberStatus }>(`${base}/invites`, {
        username,
      });
      return status;
    },
    ...options,
  });
  // No toast of their own: a 404 here means the person is gone, not the party, so the callers
  // say what failed (useMemberAnswers, MyPartyMenu's leave)
  const acceptMember = useMutation({
    mutationFn: (userId: string) => rpgWorldApi.patch(`${base}/members/${userId}`),
    onSettled,
  });
  const removeMember = useMutation({
    mutationFn: (userId: string) => rpgWorldApi.delete(`${base}/members/${userId}`),
    onSettled,
  });
  const setMyCharacters = useMutation({
    mutationFn: (characterIds: string[]) =>
      rpgWorldApi.put(`${base}/my-characters`, { characterIds }),
    ...options,
  });

  // The request to become the GM of a party without one: ask, vote on someone else's, give up
  const claimGm = useMutation({
    mutationFn: () => rpgWorldApi.post(`${base}/gm-claim`),
    ...options,
  });
  const voteGmClaim = useMutation({
    mutationFn: (accept: boolean) => rpgWorldApi.patch(`${base}/gm-claim`, { accept }),
    ...options,
  });
  const cancelGmClaim = useMutation({
    mutationFn: () => rpgWorldApi.delete(`${base}/gm-claim`),
    ...options,
  });

  return {
    party: notFound ? undefined : query.data,
    isLoading: query.isLoading,
    error: query.error,
    /** Any other failure with no party to show: it may well exist. */
    failed: query.data === undefined && !notFound && !badLink && (query.isError || query.isPaused),
    isFetching: query.isFetching,
    refetch: query.refetch,
    rename,
    setEdition,
    setJournal,
    removeImage,
    remove,
    rotateCode,
    invite,
    acceptMember,
    removeMember,
    setMyCharacters,
    claimGm,
    voteGmClaim,
    cancelGmClaim,
  };
}

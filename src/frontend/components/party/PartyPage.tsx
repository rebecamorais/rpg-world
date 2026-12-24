'use client';

import { useEffect, useRef, useState } from 'react';

import { usePathname, useRouter } from 'next/navigation';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { GmCombatPanel } from '@frontend/components/combat/GmCombatPanel';
import { PlayerCombatPanel } from '@frontend/components/combat/PlayerCombatPanel';
import { LoadError } from '@frontend/components/shared/LoadError';
import { LoadingState } from '@frontend/components/shared/LoadingState';
import { PageContainer } from '@frontend/components/shared/PageContainer';
import { Button } from '@frontend/components/ui/button';
import { useConfirm } from '@frontend/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@frontend/components/ui/dialog';
import { EmptyState, ErrorState } from '@frontend/components/ui/empty-state';
import { AppIcon } from '@frontend/components/ui/icon';
import { useCurrentUser } from '@frontend/context/UserContext';
import AppLink from '@frontend/demo/AppLink';
import { useCharacters } from '@frontend/hooks/useCharacters';
import { useEncounter } from '@frontend/hooks/useEncounter';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { neighbours, useFocusAfterRemove } from '@frontend/hooks/useFocusAfterRemove';
import { useLoadFailure } from '@frontend/hooks/useLoadFailure';
import { useParty } from '@frontend/hooks/useParty';
import { useLeaveGuard } from '@frontend/hooks/useUnsavedChanges';
import { partyQueryKey } from '@frontend/lib/query-keys';

import type { PartyView } from '@backend/contexts/parties/domain/PartyView';

import { MyPartyCharacters } from './MyPartyCharacters';
import { PartyGmClaim } from './PartyGmClaim';
import { PartyRequests, personName } from './PartyRequests';
import { PartyRoster } from './PartyRoster';
import { RolePlayCard } from './RolePlayCard';
import { usePartyLive } from './party-live';
import { useMemberAnswers } from './useMemberAnswers';
import { usePartyLoad } from './usePartyLoad';

/** Nobody brought a character yet: invite players, or wait for the ones already in. */
function RolePlayEmpty({ party }: { party: PartyView }) {
  const t = useTranslations('parties.page');
  const hasPlayers = party.people.some((p) => p.status === 'active');

  if (hasPlayers) {
    return (
      <EmptyState
        icon="Users"
        title={t('noCharactersGmWaiting')}
        description={t('noCharactersGmWaitingHint')}
      />
    );
  }
  return (
    <EmptyState
      icon="Users"
      title={t('noCharactersGm')}
      description={t('noCharactersGmHint')}
      action={
        <Button asChild variant="outline">
          <AppLink href={`/parties/${party.id}/settings#invite`}>
            <AppIcon name="UserPlus" size={18} aria-hidden="true" />
            {t('invitePlayers')}
          </AppLink>
        </Button>
      }
    />
  );
}

// Where the focus goes when the last request or invite is answered: the section after them
const ROLEPLAY_FOCUS = 'roleplay';

/** The GM's Role Play cards: who is at the table, their passives and what drives them. */
function RolePlayList({ party }: { party: PartyView }) {
  const t = useTranslations('parties.page');
  const cards = party.gm?.rolePlay ?? [];

  return (
    // Columns follow the room the section has, not the screen: the sidebar takes 256px of it
    <section aria-labelledby="party-roleplay" className="@container flex flex-col gap-4">
      <h2
        id="party-roleplay"
        tabIndex={-1}
        data-focus-key={ROLEPLAY_FOCUS}
        // The focus can land here after an answer: a ring shows it, as on any control
        className="text-heading focus-ring rounded-sm outline-none"
      >
        {t('rolePlay')}
      </h2>
      {cards.length === 0 ? (
        <RolePlayEmpty party={party} />
      ) : (
        <ul className="grid grid-cols-1 gap-5 @2xl:grid-cols-2">
          {cards.map((card) => (
            <li key={card.characterId}>
              <RolePlayCard partyId={party.id} card={card} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** On the table tab while a combat is on: says so and leads to it. */
function CombatBanner({ partyId }: { partyId: string }) {
  const t = useTranslations('parties.page');
  const tCombat = useTranslations('combat');
  const { encounter } = useEncounter(partyId);
  if (!encounter) return null;

  return (
    <AppLink
      href={`/parties/${partyId}/combat`}
      className="focus-ring border-warning-muted bg-warning/10 text-warning-flare hover:bg-warning/15 flex min-h-11 items-center justify-between gap-3 rounded-lg border px-4 py-2 transition-colors"
    >
      <span className="flex items-center gap-2 font-semibold">
        <AppIcon name="Swords" size={18} aria-hidden="true" />
        {encounter.round === 0
          ? tCombat('preparing')
          : `${tCombat('title')} · ${tCombat('round', { round: encounter.round })}`}
      </span>
      <span className="flex shrink-0 items-center gap-1 text-sm">
        {/* On a phone the arrow says it; the words stay for screen readers */}
        <span className="max-sm:sr-only">{t('goToCombat')}</span>
        <AppIcon name="ChevronRight" size={16} aria-hidden="true" />
      </span>
    </AppLink>
  );
}

/**
 * The table tab. The GM: join requests to answer, then the Role Play cards. A player: who is at
 * the table. Both see when a combat is on.
 */
export function PartyTableTab({ partyId }: { partyId: string }) {
  const t = useTranslations('parties.page');
  const tRequests = useTranslations('parties.requestsSection');
  const unnamed = useTranslations('parties.manage')('unnamed');
  const { party } = useParty(partyId);
  const { pending, answer } = useMemberAnswers(partyId);
  // The answered row leaves with its buttons, and with the focus the confirmation gave back
  const { root: focusRoot, next: focusNext, cancel: focusCancel } = useFocusAfterRemove();
  // The empty table's own way into the player's menu: one dialog, mounted whatever the roster is
  const [mineOpen, setMineOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const queryClient = useQueryClient();
  // The empty table's button had the focus. The roster can arrive after the dialog closed (a
  // realtime refetch cancels the save's own, and the save resolves early): the button then goes
  // with the empty state, and the focus would drop to the top of the page
  const emptyActionFocused = useRef(false);
  const filled = (party?.roster.length ?? 0) > 0;
  useEffect(() => {
    if (!filled || !emptyActionFocused.current) return;
    emptyActionFocused.current = false;
    if (document.activeElement === document.body || document.activeElement === null) {
      heading.current?.focus();
    }
  }, [filled]);
  if (!party) return null;

  if (party.role === 'gm') {
    // The name is read now: once answered, the person leaves the list the toast talks about
    const find = (userId: string) => party.people.find((p) => p.userId === userId);
    const nameOf = (userId: string) => {
      const person = find(userId);
      return person ? personName(person, unnamed) : unnamed;
    };
    // The next row of the same list, the one before, the other list, then the Role Play heading
    const idsOf = (status: 'requested' | 'invited') =>
      party.people.filter((p) => p.status === status).map((p) => p.userId);
    const requested = idsOf('requested');
    const invited = idsOf('invited');
    const respond = async (userId: string, run: () => Promise<boolean>) => {
      focusNext(
        userId,
        find(userId)?.status === 'invited'
          ? neighbours(invited, userId, requested.at(-1), ROLEPLAY_FOCUS)
          : neighbours(requested, userId, invited[0], ROLEPLAY_FOCUS),
      );
      if (!(await run())) focusCancel(userId); // the row stays, and so does the focus
    };
    return (
      <div ref={focusRoot} className="flex flex-col gap-6">
        <PartyRequests
          people={party.people}
          onApprove={(userId) =>
            respond(userId, () =>
              answer(userId, 'approve', {
                success: tRequests('approved', { name: nameOf(userId) }),
                gone: tRequests('alreadyAnswered', { name: nameOf(userId) }),
              }),
            )
          }
          onRemove={(userId) =>
            respond(userId, () =>
              answer(userId, 'remove', {
                success: tRequests(find(userId)?.status === 'invited' ? 'canceled' : 'declined', {
                  name: nameOf(userId),
                }),
                gone: tRequests('alreadyAnswered', { name: nameOf(userId) }),
              }),
            )
          }
          pending={pending}
        />
        <CombatBanner partyId={party.id} />
        <RolePlayList party={party} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {party.hasGm ? <CombatBanner partyId={party.id} /> : <PartyGmClaim party={party} />}
      <section aria-labelledby="party-characters" className="flex flex-col gap-4">
        <h2 id="party-characters" ref={heading} tabIndex={-1} className="text-heading outline-none">
          {t('characters')}
        </h2>
        <PartyRoster
          partyId={party.id}
          roster={party.roster}
          people={party.people}
          myCharacterIds={party.myCharacterIds}
          // The empty table leads straight to picking who to bring
          emptyAction={
            <Button
              onClick={() => setMineOpen(true)}
              // A removed element fires no blur, so this stays true when the button goes away
              onFocus={() => (emptyActionFocused.current = true)}
              onBlur={() => (emptyActionFocused.current = false)}
            >
              {t('chooseCharacters')}
            </Button>
          }
        />
      </section>
      {/* Outside the roster's empty state: saving fills the table, and that would unmount it
          open. Its button is gone by then, so the focus goes to the list's heading. */}
      <MyPartyMenu
        party={party}
        open={mineOpen}
        onOpenChange={setMineOpen}
        onCloseAutoFocus={(event) => {
          // The cache, not `party`: a save closes the dialog as soon as the refetch is in, and
          // React Query tells this component a tick later, so `party` can still be the empty table
          const roster =
            queryClient.getQueryData<PartyView>(partyQueryKey(partyId))?.roster ?? party.roster;
          if (roster.length > 0) {
            event.preventDefault();
            heading.current?.focus();
          }
        }}
      />
    </div>
  );
}

/** The combat tab: the GM's initiative tracker, or the order and turn as a player sees them. */
export function PartyCombatTab({ partyId }: { partyId: string }) {
  const t = useTranslations('combat');
  const { party } = useParty(partyId);
  const tCommon = useTranslations('common');
  const { encounter, isLoading, isError, refetch } = useEncounter(partyId);
  const live = usePartyLive();
  if (!party) return null;

  if (party.role === 'gm') return <GmCombatPanel party={party} live={live} />;
  if (!party.hasGm) return <PartyGmClaim party={party} />;
  if (isLoading) return <LoadingState thematic />;
  // A failed load isn't "no combat"
  if (!encounter && isError) {
    return (
      <ErrorState
        title={t('loadErrorTitle')}
        action={
          <Button variant="outline" onClick={() => void refetch()}>
            {tCommon('retry')}
          </Button>
        }
      />
    );
  }
  if (!encounter) return <EmptyState icon="Swords" title={t('noCombatPlayer')} />;
  return <PlayerCombatPanel partyId={party.id} edition={party.edition} live={live} />;
}

/**
 * A player's own business with the party, out of the way of play: who they bring, and leaving.
 * With `open` it is opened from outside and has no button of its own (the empty table's).
 */
export function MyPartyMenu({
  party,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  party: PartyView;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const t = useTranslations('parties');
  const confirm = useConfirm();
  const router = useRouter();
  const { currentUser } = useCurrentUser();
  const mine = useCharacters();
  const { getErrorMessage } = useErrorMessage();
  const { setMyCharacters, removeMember } = useParty(party.id);
  // Opened from outside (`open`), or by its own button
  const [ownOpen, setOwnOpen] = useState(false);
  const isOpen = open ?? ownOpen;
  const setOpen = onOpenChange ?? setOwnOpen;
  const tCommon = useTranslations('common');
  const pathname = usePathname();
  const tCharacters = useTranslations('characters');
  const mineLoad = useLoadFailure({
    failed: mine.failed,
    loaded: !mine.failed && !mine.isLoading && !mine.isFetching,
    isFetching: mine.isFetching,
    refetch: mine.refetch,
  });
  // Picks not saved yet: closing (X, Esc, a tap outside) or leaving the page asks first
  const [dirty, setDirty] = useState(false);
  useLeaveGuard(isOpen && dirty, (path) => path === pathname, tCommon('leaveConfirm'));

  const closeOrAsk = async (next: boolean) => {
    if (next || !dirty) return setOpen(next);
    const ok = await confirm({
      title: tCommon('discardConfirmTitle'),
      description: tCommon('discardConfirm'),
      confirmLabel: tCommon('discard'),
      destructive: true,
    });
    if (ok) setOpen(false);
  };

  // Saved, it closes: the toast says it worked, and the dialog has nothing left to do
  const save = async (characterIds: string[]) => {
    try {
      await setMyCharacters.mutateAsync(characterIds);
      toast.success(t('mine.saved'));
      setOpen(false);
    } catch {
      // useParty already shows the error
    }
  };

  // Nobody else could open a party without a GM: its last player leaving deletes it
  const lastPlayer = !party.hasGm && party.people.filter((p) => p.status === 'active').length <= 1;

  const leave = async () => {
    if (!currentUser) return;
    const ok = await confirm({
      title: t(lastPlayer ? 'mine.leaveTitleLastPlayer' : 'mine.leaveTitle'),
      description: t(lastPlayer ? 'mine.leaveConfirmLastPlayer' : 'mine.leaveConfirm'),
      confirmLabel: t('mine.leave'),
      destructive: true,
    });
    if (!ok) return;
    // mutateAsync, not mutate's callbacks: the party reload that follows answers "not found" and
    // unmounts this dialog before a callback would run
    try {
      await removeMember.mutateAsync(currentUser.id);
      toast.success(t('mine.left'));
      router.push('/parties');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={closeOrAsk}>
      {open === undefined && (
        <DialogTrigger asChild>
          <Button variant="outline">
            <AppIcon name="User" size={18} aria-hidden="true" />
            {t('mine.open')}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t('mine.title')}</DialogTitle>
          <DialogDescription>{t('mine.description')}</DialogDescription>
        </DialogHeader>
        {mineLoad.failed ? (
          <LoadError title={tCharacters('listLoadError')} load={mineLoad} />
        ) : mine.isLoading ? (
          <LoadingState thematic />
        ) : (
          <MyPartyCharacters
            // A new list from the server (another device) starts the picker over
            key={party.myCharacterIds.join()}
            characters={mine.characters}
            selected={party.myCharacterIds}
            onSave={save}
            isSaving={setMyCharacters.isPending}
            onDirtyChange={setDirty}
          />
        )}
        {/* Apart from Save, below a rule: leaving is not one more way to save the list */}
        <div className="border-border border-t pt-4">
          <Button
            // Deleting the whole party is red all over (acoes-destrutivas.md)
            variant={lastPlayer ? 'destructive' : 'destructive-ghost'}
            onClick={leave}
            loading={removeMember.isPending}
          >
            {t('mine.leave')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Not found, or not the person's party (the API answers the same for both). */
export function PartyNotFound() {
  const t = useTranslations('parties.page');

  return (
    <EmptyState
      icon="Shield"
      // The page's only heading: nothing else on it names it
      titleAs="h1"
      title={t('notFoundTitle')}
      description={t('notFoundDescription')}
      className="w-full max-w-lg"
      action={
        <AppLink href="/parties" className="text-primary-flare text-sm underline">
          {t('backToParties')}
        </AppLink>
      }
    />
  );
}

/**
 * The demo's party: the GM's Role Play cards only. The app's party is the tabbed frame
 * (PartyFrame) around PartyTableTab and the other tabs.
 */
export function PartyPage({ partyId }: { partyId: string }) {
  const tDemo = useTranslations('demo');
  const query = useParty(partyId);
  const { party, isLoading } = query;
  const loadError = usePartyLoad(query);

  if (loadError) return loadError;
  if (isLoading) return <LoadingState thematic />;
  if (!party) return <PartyNotFound />;

  // The visitor gets the GM's view, which shows more of the app; she is not the GM, so it says so
  return (
    <PageContainer title={party.name} eyebrow={tDemo('gmEyebrow')}>
      <RolePlayList party={party} />
    </PageContainer>
  );
}

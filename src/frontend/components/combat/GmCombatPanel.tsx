'use client';

import { useLayoutEffect, useRef, useState } from 'react';

import Link from 'next/link';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { LoadError } from '@frontend/components/shared/LoadError';
import { LoadingState } from '@frontend/components/shared/LoadingState';
import { Button } from '@frontend/components/ui/button';
import { useConfirm } from '@frontend/components/ui/confirm-dialog';
import { EmptyState, ErrorState } from '@frontend/components/ui/empty-state';
import { AppIcon } from '@frontend/components/ui/icon';
import { NumberInput } from '@frontend/components/ui/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@frontend/components/ui/select';
import { useCharacters } from '@frontend/hooks/useCharacters';
import { useEncounter } from '@frontend/hooks/useEncounter';
import { neighbours, useFocusAfterRemove } from '@frontend/hooks/useFocusAfterRemove';
import { useLoadFailure } from '@frontend/hooks/useLoadFailure';
import { useMediaQuery } from '@frontend/hooks/useMediaQuery';
import {
  isSortedByInitiative,
  sortByInitiative,
  tiedNeighbors,
} from '@frontend/lib/initiative-order';
import { cn } from '@frontend/lib/utils';

import {
  type ActiveCondition,
  type GmRow,
  MAX_ENEMIES_PER_ADD,
  type NpcSide,
} from '@backend/contexts/combat/domain/Encounter';
import type { ParticipantPatch } from '@backend/contexts/combat/domain/repository/combat.repo';
import type { PartyView } from '@backend/contexts/parties/domain/PartyView';

import { CombatConnection } from './CombatConnection';
import { CombatRow } from './CombatRow';
import { SelectedPanel } from './SelectedPanel';
import { TurnBar } from './TurnBar';

const NPC_SIDES: NpcSide[] = ['enemy', 'ally', 'neutral'];
const ADD_LABEL = { enemy: 'addEnemy', ally: 'addAlly', neutral: 'addNeutral' } as const;
// One "whose turn" toast at a time: each turn replaces the last instead of stacking over the panel
const TURN_TOAST_ID = 'combat-turn';
// Where the focus goes when the last row leaves, and when ending the combat swaps the panel
const ADD_NPC_FOCUS = 'add-npc';
const END_COMBAT_FOCUS = 'end-combat';
const PREPARE_FOCUS = 'prepare';

/**
 * Who gets the turn back, as `previous_turn` picks it: the last row before the current one that
 * isn't a death the players know of, or else (wrapping, one round back) the last such row. Null at
 * the start, round 1 with nobody playable before the current one, where the server refuses.
 */
function previousPlayable(rows: GmRow[], round: number): GmRow | null {
  const index = rows.findIndex((row) => row.isCurrent);
  if (index < 0) return null;
  const playable = (row: GmRow) => !row.deathRevealed;
  const before = rows.slice(0, index).findLast(playable);
  if (before) return before;
  if (round <= 1) return null;
  // Only revealed deaths left: the server's fallback, so going back never gets stuck
  return rows.findLast(playable) ?? rows[index - 1] ?? rows[rows.length - 1];
}

/**
 * Who gets the turn after the current one, as `end_turn` picks it: the next row that isn't a death
 * the players know of, wrapping to the top; with only revealed deaths left, simply the next row.
 */
function nextPlayable(rows: GmRow[]): GmRow | null {
  const index = rows.findIndex((row) => row.isCurrent);
  if (index < 0) return null;
  const playable = (row: GmRow) => !row.deathRevealed;
  return (
    rows.slice(index + 1).find(playable) ??
    rows.find(playable) ??
    rows[index + 1] ??
    rows[0] ??
    null
  );
}

/** Picks one of the GM's NPC sheets, how many come from it and on which side they fight. */
function AddNpc({
  onAdd,
  isBusy,
}: {
  onAdd: (characterId: string, count: number, side: NpcSide) => void;
  isBusy: boolean;
}) {
  const t = useTranslations('combat');
  const npcs = useCharacters('npc');
  const { characters: sheets } = npcs;
  const load = useLoadFailure({
    failed: npcs.failed,
    loaded: !npcs.failed && !npcs.isLoading && !npcs.isFetching,
    isFetching: npcs.isFetching,
    refetch: npcs.refetch,
  });
  const [sheetId, setSheetId] = useState('');
  const [count, setCount] = useState(1);
  // `count` keeps the last valid number: with "30" on screen (over the limit) it is still 3
  const [countValid, setCountValid] = useState(true);
  const [side, setSide] = useState<NpcSide>('enemy');

  if (load.failed) return <LoadError title={t('enemySheetsLoadError')} load={load} />;
  if (npcs.isLoading) return <LoadingState thematic />;

  if (sheets.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t('noEnemySheets')}{' '}
        <Link href="/characters/npcs" className="text-primary-flare underline">
          {t('manageEnemySheets')}
        </Link>
      </p>
    );
  }

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (sheetId && countValid) onAdd(sheetId, count, side);
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="text-label text-muted-foreground">{t('enemySheet')}</span>
        <Select value={sheetId} onValueChange={setSheetId}>
          <SelectTrigger className="w-48" aria-label={t('enemySheet')}>
            <SelectValue placeholder={t('chooseEnemySheet')} />
          </SelectTrigger>
          <SelectContent>
            {sheets.map((sheet) => (
              <SelectItem key={sheet.id} value={sheet.id}>
                {sheet.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-label text-muted-foreground">{t('count')}</span>
        {/* Keeps the typed text (clearing it doesn't snap back to 1); only a valid count is used */}
        <NumberInput
          min={1}
          max={MAX_ENEMIES_PER_ADD}
          value={count}
          onValueChange={setCount}
          onValidityChange={setCountValid}
          // As tall as the NPC select beside it, so both labels sit on one line
          className="h-10 w-20"
        />
      </label>
      <div className="flex flex-col gap-1">
        <span className="text-label text-muted-foreground">{t('side')}</span>
        <div role="group" aria-label={t('side')} className="flex">
          {NPC_SIDES.map((option) => (
            <Button
              key={option}
              type="button"
              variant="outline"
              aria-pressed={side === option}
              onClick={() => setSide(option)}
              className={cn(
                'first:rounded-r-none last:rounded-l-none last:border-l-0',
                side === option &&
                  'border-character-muted bg-character-surface text-character-flare',
              )}
            >
              {t(option)}
            </Button>
          ))}
        </div>
      </div>
      <Button type="submit" variant="outline" disabled={!sheetId || !countValid} loading={isBusy}>
        {t(ADD_LABEL[side])}
      </Button>
      <Button asChild variant="ghost">
        <Link href="/characters/npcs">{t('manageEnemySheets')}</Link>
      </Button>
    </form>
  );
}

/**
 * The GM's combat mode: an initiative tracker with the party's characters and enemies from the
 * GM's npc sheets, the round and the current turn. Every change reaches the players live.
 */
export function GmCombatPanel({ party, live }: { party: PartyView; live: boolean }) {
  const t = useTranslations('combat');
  const tCommon = useTranslations('common');
  const confirm = useConfirm();
  const combat = useEncounter(party.id);
  const encounter = combat.encounter?.role === 'gm' ? combat.encounter : null;
  // Larger screens: the open row's edits sit in a panel beside the list instead of inside it
  const sidePanel = useMediaQuery('(min-width: 1024px)') === true;
  const [picked, setPicked] = useState<string | null>(null);
  const [addingNpc, setAddingNpc] = useState(false);
  // Whose number field in the panel has the focus. It saves on leaving the field, and a field that
  // goes away never does: a turn ended by a player meanwhile keeps the panel there
  const [typingOn, setTypingOn] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  // Nor does a field that goes away tell it lost the focus (its value changed on another device,
  // the window got narrower): without this, every turn would bring the panel back to that row
  useLayoutEffect(() => {
    if (typingOn && !panel.current?.contains(document.activeElement)) setTypingOn(null);
  }, [typingOn, encounter, sidePanel]);
  // Like an open row: the GM's pick holds until the turn moves, then the panel follows the turn
  const currentId = encounter?.rows.find((row) => row.isCurrent)?.participantId ?? null;
  const [turnSeen, setTurnSeen] = useState(currentId);
  if (turnSeen !== currentId) {
    setTurnSeen(currentId);
    setPicked(typingOn);
  }
  // A removed row leaves with its "Remove", and ending the combat swaps the whole panel: the focus
  // the confirmation gave back would fall to the page's start
  const { root: focusRoot, next: focusNext, cancel: focusCancel } = useFocusAfterRemove();

  // Not loaded isn't "no combat": "Prepare combat" there would only hit the one that exists
  if (!encounter && combat.isLoading) return <LoadingState thematic />;
  if (!encounter && combat.isError) {
    return (
      <ErrorState
        title={t('loadErrorTitle')}
        action={
          <Button variant="outline" onClick={() => void combat.refetch()}>
            {tCommon('retry')}
          </Button>
        }
      />
    );
  }
  if (!encounter) {
    return (
      <div ref={focusRoot}>
        <EmptyState
          icon="Swords"
          title={t('noCombat')}
          action={
            <Button
              onClick={() => combat.create.mutate()}
              loading={combat.create.isPending}
              data-focus-key={PREPARE_FOCUS}
            >
              {t('prepare')}
            </Button>
          }
        />
      </div>
    );
  }

  const { rows, round } = encounter;
  const ids = rows.map((row) => row.participantId);
  const inCombat = new Set(rows.map((row) => row.characterId));
  const missing = party.roster.filter((c) => !inCombat.has(c.characterId));
  const current = rows.find((row) => row.isCurrent);
  const selected = rows.find((row) => row.participantId === picked) ?? current ?? rows[0] ?? null;

  const swap = (a: string, b: string) =>
    combat.setOrder.mutate(ids.map((id) => (id === a ? b : id === b ? a : id)));
  const back = round > 0 ? previousPlayable(rows, round) : null;
  const next = round > 0 ? nextPlayable(rows) : null;
  const sorted = isSortedByInitiative(rows);

  const handlers = (row: GmRow, index: number) => ({
    onChange: (patch: ParticipantPatch) =>
      combat.updateParticipant.mutate({ participantId: row.participantId, ...patch }),
    swapWith: Object.values(tiedNeighbors(rows, index))
      .filter((neighbor) => neighbor !== undefined)
      .map(({ participantId, name }) => ({ participantId, name })),
    onSwap: (other: string) => swap(row.participantId, other),
    onConditionsChange: (conditions: ActiveCondition[]) =>
      combat.setConditions.mutate({ participantId: row.participantId, conditions }),
    onRemove: async () => {
      const ok = await confirm({
        title: t('removeConfirm', { name: row.name }),
        description: t('removeConfirmDescription'),
        confirmLabel: t('remove', { name: row.name }),
        destructive: true,
      });
      if (!ok) return;
      // The next row, else the one before, else "Add NPC"
      focusNext(row.participantId, neighbours(ids, row.participantId, ADD_NPC_FOCUS));
      // mutateAsync, not mutate's own onError: TanStack drops that one when a newer remove started
      try {
        await combat.removeParticipant.mutateAsync(row.participantId);
      } catch {
        focusCancel(row.participantId); // the row stays, and so does the focus
      }
    },
  });

  const list = (
    <div className="flex min-w-0 flex-col gap-4">
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <ol aria-label={t('order')} className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <CombatRow
              key={row.participantId}
              partyId={party.id}
              row={row}
              currentId={currentId}
              waiting={round > 0 && !row.isCurrent}
              edition={party.edition}
              detailsInline={!sidePanel}
              selected={selected?.participantId === row.participantId}
              onSelect={() => setPicked(row.participantId)}
              {...handlers(row, index)}
            />
          ))}
        </ol>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {missing.length > 0 && (
          <Button
            variant="outline"
            loading={combat.addParticipants.isPending}
            onClick={() => combat.addParticipants.mutate(missing.map((c) => c.characterId))}
          >
            {t('addPartyCharacters')}
          </Button>
        )}
        {rows.length > 1 && (
          // Lit up when the list is out of order, e.g. after a player typed their initiative
          <Button
            variant="outline"
            loading={combat.setOrder.isPending}
            onClick={() => combat.setOrder.mutate(sortByInitiative(rows))}
            className={cn(!sorted && 'border-warning-flare text-warning-flare')}
          >
            <AppIcon name="ArrowUpDown" size={16} aria-hidden="true" />
            {t('sortByInitiative')}
            {!sorted && <span>· {t('orderChanged')}</span>}
          </Button>
        )}
        {/* Adding an NPC is now and then: behind a button, so the list stays the screen */}
        <Button
          variant="outline"
          aria-expanded={addingNpc}
          aria-controls="combat-add-npc"
          onClick={() => setAddingNpc((open) => !open)}
          data-focus-key={ADD_NPC_FOCUS}
        >
          <AppIcon name={addingNpc ? 'X' : 'Plus'} size={16} aria-hidden="true" />
          {t('addNpc')}
        </Button>
      </div>

      <div id="combat-add-npc" hidden={!addingNpc}>
        <AddNpc
          isBusy={combat.addParticipant.isPending}
          onAdd={(characterId, count, side) =>
            combat.addParticipant.mutate({ characterId, count, side })
          }
        />
      </div>

      <TurnBar>
        <p className="text-muted-foreground min-w-0 flex-1 truncate text-sm">
          {round === 0
            ? t('preparing')
            : next
              ? t.rich('nextUp', {
                  name: next.name,
                  strong: (chunks) => (
                    <span className="text-foreground font-semibold">{chunks}</span>
                  ),
                })
              : null}
        </p>
        {round === 0 ? (
          <Button
            onClick={() => combat.start.mutate()}
            disabled={rows.length === 0}
            loading={combat.start.isPending}
          >
            {t('start')}
          </Button>
        ) : (
          current && (
            <>
              <Button
                variant="outline"
                disabled={!back}
                loading={combat.previousTurn.isPending}
                aria-label={t('previousTurn')}
                onClick={() => {
                  // The name is known now; after the refetch the list may have changed
                  const name = back?.name;
                  combat.previousTurn.mutate(undefined, {
                    onSuccess: () => {
                      if (name) toast(t('turnBackTo', { name }), { id: TURN_TOAST_ID });
                    },
                  });
                }}
              >
                <AppIcon name="RotateCcw" size={16} aria-hidden="true" />
                <span className="max-sm:sr-only">{t('previousTurn')}</span>
              </Button>
              <Button
                onClick={() => {
                  // Same as going back: say whose turn it is now, read before the refetch
                  const name = next?.name;
                  combat.endTurn.mutate(current.participantId, {
                    onSuccess: () => {
                      if (name) toast(t('turnPassedTo', { name }), { id: TURN_TOAST_ID });
                    },
                  });
                }}
                loading={combat.endTurn.isPending}
              >
                {t('endTurn')}
              </Button>
            </>
          )
        )}
      </TurnBar>
    </div>
  );

  return (
    // Phones: room under the list for the turn bar, above the tab bar
    <div ref={focusRoot} className="flex flex-col gap-5 pb-20 md:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-heading">{round === 0 ? t('preparing') : t('round', { round })}</h2>
        <Button
          variant="destructive-ghost"
          loading={combat.finish.isPending}
          data-focus-key={END_COMBAT_FOCUS}
          onClick={async () => {
            const ok = await confirm({
              title: t('endCombatTitle'),
              description: t('endCombatConfirm'),
              confirmLabel: t('endCombat'),
              destructive: true,
            });
            if (!ok) return;
            focusNext(END_COMBAT_FOCUS, [PREPARE_FOCUS]);
            combat.finish.mutate(undefined, {
              onError: () => focusCancel(END_COMBAT_FOCUS), // the combat goes on
            });
          }}
        >
          {t('endCombat')}
        </Button>
      </div>

      <CombatConnection live={live} />

      {sidePanel && selected ? (
        <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start gap-6">
          {list}
          <SelectedPanel
            key={selected.participantId}
            ref={panel}
            partyId={party.id}
            row={selected}
            edition={party.edition}
            onTypingChange={(typing) => setTypingOn(typing ? selected.participantId : null)}
            {...handlers(selected, rows.indexOf(selected))}
          />
        </div>
      ) : (
        list
      )}
    </div>
  );
}

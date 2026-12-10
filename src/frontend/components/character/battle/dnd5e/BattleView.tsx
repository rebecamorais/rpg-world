'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';

import { useNavParty } from '@frontend/components/character/sheet/useSheetTabs';
import { useCharacterMeta, useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useCurrentUser } from '@frontend/context/UserContext';
import { useDemo } from '@frontend/demo/DemoContext';
import { useParty } from '@frontend/hooks/useParty';
import { useRoll } from '@frontend/hooks/useRoll';
import { useRollHistory } from '@frontend/hooks/useRollHistory';
import { useRollTargets, useTargetChannel } from '@frontend/hooks/useRollTargets';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';
import { browserStorage } from '@frontend/lib/rolls/roll-history';
import {
  type RollTargetChoice,
  pickTarget,
  readTargetPreference,
  suggestedTarget,
  writeTargetPreference,
} from '@frontend/lib/rolls/roll-target';

import type { PublicRoll } from '@backend/contexts/rolls/domain/roll-views';

import { undisclosedWhat } from '@shared/dice/undisclosed-action';
import { SheetRollError } from '@shared/systems/dnd5e/dice/sheet-roll';

import { ApplyInitiative } from '../ApplyInitiative';
import { BattleVitals } from '../BattleVitals';
import { RollAnnouncer } from '../RollAnnouncer';
import { RollHistoryList } from '../RollHistoryList';
import { type D20Mode, RollModePicker } from '../RollModePicker';
import { type PanelOutcome, RollResultPanel } from '../RollResultPanel';
import { RollResultSurface } from '../RollResultSurface';
import { RollTargetPicker } from '../RollTargetPicker';
import type { RollRequest, Roller } from '../roll-request';
import { useCriticalMarks } from '../useCriticalMarks';
import { AttacksList } from './AttacksList';
import { ChecksList } from './ChecksList';
import { FreeRoller } from './FreeRoller';
import { useRollLabel } from './useRollLabel';
import { useSheetRolls } from './useSheetRolls';

/** The roll on screen: what was asked, and what came of it. */
interface Shown {
  request: RollRequest & { mode: NonNullable<RollRequest['mode']> };
  outcome: PanelOutcome;
  /** When the outcome is `unknown`: since when the party's event may still arrive. */
  waitingSince?: number;
  /** The party it was sent to, when this character is in that party's combat. */
  combatParty?: string;
}

// How long after a timeout one's own `roll` event still counts as that roll's answer
const LATE_EVENT_MS = 30_000;

/**
 * Whether an event is the one this request asked for: an NPC's comes back with no character and
 * without its action's name.
 */
const answers = (heard: { what: string; characterId?: string | null }, asked: string) =>
  heard.what === asked || (!heard.characterId && heard.what === undisclosedWhat(asked));

/**
 * The Battle tab (#366): the sheet's numbers read only, a die beside each one, where the roll
 * goes, and what came of it. The server rolls on the saved sheet; this tab only asks. In the demo,
 * and when the route failed and the person asks, the roll is made here, marked as local.
 */
export function BattleView() {
  const t = useTranslations('rolls');
  const { id } = useCharacterMeta();
  const character = useLoadedCharacter();
  const { isDemo } = useDemo();
  const { currentUser } = useCurrentUser();
  const sheet = useSheetRolls(id);
  const labelOf = useRollLabel();
  const history = useRollHistory();
  const marks = useCriticalMarks();

  // Where the roll goes (decision 7): never in the demo
  const targetsQuery = useRollTargets(id, { enabled: !isDemo });
  const targets = useMemo(
    () => (isDemo ? [] : (targetsQuery.data ?? [])),
    [isDemo, targetsQuery.data],
  );
  const navParty = useNavParty();
  const [chosenNow, setChosenNow] = useState<RollTargetChoice | null>(null);
  const target = isDemo ? 'self' : pickTarget({ chosenNow, navPartyId: navParty, targets });
  const partyName =
    target === 'self' ? null : (targets.find((p) => p.partyId === target)?.name ?? null);
  const userId = currentUser?.id ?? null;
  const preference = useMemo(
    () => (userId && !isDemo ? readTargetPreference(browserStorage, userId, id) : null),
    [userId, isDemo, id],
  );

  // A party that leaves the list while marked: say so, and the roll goes only to me (decision 9)
  const [removedFrom, setRemovedFrom] = useState<string | null>(null);
  const lastParty = useRef<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (!targetsQuery.isSuccess) return;
    const last = lastParty.current;
    if (last && !targets.some((p) => p.partyId === last.id)) {
      setRemovedFrom(last.name);
      // Only me from now on, never another party by itself, nor this one if it comes back
      setChosenNow('self');
      lastParty.current = null;
    }
    if (target !== 'self' && partyName) lastParty.current = { id: target, name: partyName };
    if (target === 'self' && chosenNow === 'self') lastParty.current = null;
  }, [targets, targetsQuery.isSuccess, target, partyName, chosenNow]);

  const choose = (choice: RollTargetChoice) => {
    setChosenNow(choice);
    setRemovedFrom(null);
    if (choice !== 'self' && userId) writeTargetPreference(browserStorage, userId, id, choice);
  };

  // The marked party's rolls, named by its roster (decision 10)
  const listening = target === 'self' ? null : target;
  const { party } = useParty(listening ?? '');
  const [shown, setShown] = useState<Shown | null>(null);
  const [open, setOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // My own rolls heard on the party's channel: the server publishes before it answers, so on a
  // timeout the event may already be here (decision 14)
  const ownEvents = useRef<{ entry: HistoryEntry; heardAt: number }[]>([]);

  const show = useCallback(
    (next: Shown, title: string) => {
      setShown(next);
      setOpen(true);
      const outcome = next.outcome;
      if (outcome.kind === 'roll') {
        setAnnouncement(t('result.announce', { what: title, total: outcome.roll.displayTotal }));
      }
    },
    [t],
  );

  const onPartyRoll = useCallback(
    (roll: PublicRoll) => {
      const person = party?.people.find((p) => p.userId === roll.actorId);
      const gm = person?.status === 'gm';
      const characterName = roll.characterId
        ? (party?.roster.find((c) => c.characterId === roll.characterId)?.name ?? null)
        : null;
      const entry: HistoryEntry = {
        id: roll.rollId,
        at: Date.now(),
        origin: 'party',
        local: false,
        partyId: listening ?? undefined,
        ...(roll.characterId && { characterId: roll.characterId }),
        who: { actor: person?.username ?? undefined, character: characterName ?? undefined, gm },
        what: roll.what,
        type: roll.type,
        mode: roll.mode,
        parts: roll.parts,
        ...(roll.markers && { markers: roll.markers }),
        total: roll.total,
        displayTotal: roll.displayTotal,
        ...(roll.label && { label: roll.label }),
        ...(roll.itemRef && { itemRef: roll.itemRef }),
      };
      history.add(entry);
      if (roll.actorId === userId) {
        ownEvents.current = [...ownEvents.current.slice(-19), { entry, heardAt: Date.now() }];
      }
      // A timed-out roll of mine that did reach the party: it is the official answer (decision 14)
      setShown((current) => {
        if (
          current?.outcome.kind !== 'unknown' ||
          roll.actorId !== userId ||
          !answers(roll, current.request.what) ||
          Date.now() - (current.waitingSince ?? 0) > LATE_EVENT_MS
        ) {
          return current;
        }
        return {
          request: current.request,
          outcome: { kind: 'roll', roll: { ...entry, published: true } },
          combatParty: current.combatParty,
        };
      });
    },
    [party, listening, history, userId],
  );
  const { live } = useTargetChannel(listening, targetsQuery.data, onPartyRoll);

  const who = useMemo(() => ({ character: character.name }), [character.name]);
  const api = useRoll({ characterId: id, history, who });
  const [mode, setMode] = useState<D20Mode>('normal');
  const [pending, setPending] = useState<string | null>(null);

  const rollHere = useCallback(
    (request: Shown['request']) => {
      try {
        const local = sheet.rollLocal(request.what, request.mode);
        const entry: HistoryEntry = {
          ...local,
          at: Date.now(),
          origin: 'own',
          who,
          characterId: id,
        };
        history.add(entry);
        show({ request, outcome: { kind: 'roll', roll: entry } }, request.title);
        marks.afterRoll(request, !!local.markers?.critical);
      } catch (error) {
        if (!(error instanceof SheetRollError)) throw error;
        show(
          {
            request,
            outcome: { kind: 'refused', code: `roll_error_${error.code.replaceAll('-', '_')}` },
          },
          request.title,
        );
      }
    },
    [sheet, who, id, history, show, marks],
  );

  const roll = useCallback(
    async (asked: RollRequest) => {
      // One roll at a time: a second touch neither asks again nor spends the picked mode
      if (pending !== null) return;
      const request = { ...asked, mode: asked.mode ?? mode };
      setAnchor(asked.anchor);
      // The picker's mode is for the next roll only
      if (asked.mode === undefined) setMode('normal');
      if (isDemo) return rollHere(request);

      setPending(request.what);
      const combatParty =
        target !== 'self' && targets.some((p) => p.partyId === target && p.inCombat)
          ? target
          : undefined;
      const startedAt = Date.now();
      const outcome = await api.roll({
        target: target === 'self' ? 'self' : `party:${target}`,
        what: request.what,
        mode: request.mode,
      });
      // Another roll is on its way: its "rolling" stays until it answers
      if (outcome.status === 'busy') return;
      setPending(null);
      switch (outcome.status) {
        case 'done': {
          show(
            {
              request,
              outcome: { kind: 'roll', roll: { ...outcome.roll, local: false } },
              combatParty,
            },
            request.title,
          );
          marks.afterRoll(request, !!outcome.roll.markers?.critical);
          return;
        }
        case 'refused':
          return show(
            {
              request,
              outcome: { kind: 'refused', code: outcome.code, retryAfter: outcome.retryAfter },
            },
            request.title,
          );
        case 'failed':
          return show({ request, outcome: { kind: 'failed' } }, request.title);
        case 'unknown': {
          // The event of this roll may have arrived while the request waited
          const heard = ownEvents.current.findLast(
            (e) => e.heardAt >= startedAt && answers(e.entry, request.what),
          );
          if (heard) {
            show(
              {
                request,
                outcome: { kind: 'roll', roll: { ...heard.entry, published: true } },
                combatParty,
              },
              request.title,
            );
            marks.afterRoll(request, !!heard.entry.markers?.critical);
            return;
          }
          return show(
            { request, outcome: { kind: 'unknown' }, waitingSince: Date.now(), combatParty },
            request.title,
          );
        }
      }
    },
    [pending, mode, isDemo, rollHere, api, target, targets, show, marks],
  );

  const roller: Roller = {
    roll: (request) => void roll(request),
    pending,
    mode,
    party: partyName,
  };

  const shownTitle = shown?.request.title ?? '';
  const canRollLocally =
    shown && (shown.outcome.kind === 'failed' || shown.outcome.kind === 'unknown');

  return (
    <div className="flex flex-col gap-6" data-testid="battle">
      <BattleVitals roller={roller} />

      <div className="border-border bg-card flex flex-col gap-4 rounded-xl border p-3">
        {isDemo ? (
          <p className="text-caption text-muted-foreground">{t('battle.demoLocal')}</p>
        ) : (
          <RollTargetPicker
            targets={targets}
            value={target}
            onChange={choose}
            suggestion={suggestedTarget(preference, targets)}
            live={live}
            removedFrom={removedFrom}
          />
        )}
        <RollModePicker value={mode} onChange={setMode} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <AttacksList
            actions={sheet.actions}
            itemOf={sheet.itemOf}
            attackBonusOf={sheet.attackBonusOf}
            roller={roller}
            critical={marks.marked}
            onCriticalChange={marks.set}
          />
          <FreeRoller roller={roller} />
          <RollHistoryList
            entries={history.entries}
            available={history.available}
            labelOf={(entry) => labelOf(entry, sheet.itemOf)}
          />
        </div>
        <div className="flex flex-col gap-6">
          <ChecksList display={sheet.display} roller={roller} />
        </div>
      </div>

      <RollAnnouncer text={announcement} />
      {shown && (
        <RollResultSurface open={open} onOpenChange={setOpen} anchor={anchor}>
          {(renderTitle) => (
            <RollResultPanel
              title={shownTitle}
              outcome={shown.outcome}
              renderTitle={renderTitle}
              onRollLocally={canRollLocally ? () => rollHere(shown.request) : undefined}
            >
              {shown.outcome.kind === 'roll' &&
                !shown.outcome.roll.local &&
                shown.request.what === 'initiative' &&
                shown.combatParty && (
                  <ApplyInitiative
                    partyId={shown.combatParty}
                    characterId={id}
                    total={shown.outcome.roll.total}
                  />
                )}
            </RollResultPanel>
          )}
        </RollResultSurface>
      )}
    </div>
  );
}

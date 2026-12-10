'use client';

import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';

import type { RollMode, RollResult } from '@shared/dice/roll';

import type { DiceRenderer } from './dice/dice-renderer';
import { playHits } from './dice/dice-sound';
import { plannedKinds, tableDice } from './dice/roll-dice';
import { type Presentation, landingMs } from './presentation';
import { type Luck, type Network, askServer, formulaOf, rollOnDevice } from './simulated-server';
import type { LabRoll } from './simulated-sheet';

export interface DoneRoll {
  id: number;
  roll: LabRoll;
  mode: RollMode;
  result: RollResult;
  /** Made in this browser after a failure: never at the table. */
  local: boolean;
  to: string;
}

export type Shown =
  | { phase: 'idle' }
  /** Asked; `answered` says the server spoke and only the animation is left. */
  | {
      phase: 'rolling';
      roll: LabRoll;
      mode: RollMode;
      answered: boolean;
      slow: boolean;
      look: Presentation;
    }
  | { phase: 'result'; done: DoneRoll }
  | { phase: 'failed' | 'lost'; roll: LabRoll; mode: RollMode }
  | { phase: 'refused'; roll: LabRoll; retryAfter: number };

/** When the wait needs words. */
const SLOW_MS = 1000;
/** Two taps on the same button closer than this are one intention. */
const DOUBLE_TAP_MS = 450;

export interface Timing {
  look: Presentation;
  acknowledgedMs: number;
  answeredMs: number;
  shownMs: number;
}

/**
 * One roll at a time, from the tap to the number:
 * the request leaves at once, the dice go up, the answer decides, the dice come down on it. The
 * result is kept apart until they land, so nothing on the page (history, announcement, critical)
 * tells it early. Nothing here waits for an animation to end without a timer of its own.
 */
export function useRollFlow({
  look,
  renderer,
  sound,
  network,
  luck,
  to,
}: {
  look: Presentation;
  renderer: RefObject<DiceRenderer | null>;
  sound: boolean;
  network: Network;
  luck: Luck;
  to: string;
}) {
  const [shown, setShown] = useState<Shown>({ phase: 'idle' });
  const [history, setHistory] = useState<DoneRoll[]>([]);
  const [critical, setCritical] = useState<ReadonlySet<string>>(new Set());
  const [ignoredTaps, setIgnoredTaps] = useState(0);
  const [timing, setTiming] = useState<Timing | null>(null);

  const token = useRef(0);
  const waiting = useRef(false);
  const last = useRef({ id: '', at: -Infinity, shownAt: -Infinity });
  const held = useRef<{
    token: number;
    done: DoneRoll;
    startedAt: number;
    answeredMs: number;
    acknowledgedMs: number;
    look: Presentation;
  } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const stopTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => stopTimers, []);

  /** Shows the held result, once, whoever asks first: the landing, the timer, or a tap to skip. */
  const reveal = useCallback(() => {
    const now = held.current;
    if (!now) return;
    held.current = null;
    stopTimers();
    renderer.current?.finish();
    last.current.shownAt = performance.now();
    setShown({ phase: 'result', done: now.done });
    setHistory((entries) => [now.done, ...entries].slice(0, 20));
    setTiming({
      look: now.look,
      acknowledgedMs: now.acknowledgedMs,
      answeredMs: now.answeredMs,
      shownMs: performance.now() - now.startedAt,
    });
    const { roll, result } = now.done;
    if (roll.type === 'attack' && roll.source) {
      const source = roll.source;
      setCritical((marked) => {
        const next = new Set(marked);
        if (result.markers?.critical) next.add(source);
        else next.delete(source);
        return next;
      });
    }
  }, [renderer]);

  const markCritical = useCallback((source: string, on: boolean) => {
    setCritical((marked) => {
      const next = new Set(marked);
      if (on) next.add(source);
      else next.delete(source);
      return next;
    });
  }, []);

  /** False when the tap was taken as a repeat of the roll on its way. */
  const roll = useCallback(
    (asked: LabRoll, mode: RollMode): boolean => {
      const startedAt = performance.now();
      const sameTap = last.current.id === asked.id && startedAt - last.current.at < DOUBLE_TAP_MS;
      const stillFlying = held.current?.done.roll.id === asked.id;
      if (waiting.current || sameTap || stillFlying) {
        setIgnoredTaps((n) => n + 1);
        return false;
      }
      // Another action while the last dice still fall: show that result now and go on
      reveal();
      last.current.id = asked.id;
      last.current.at = startedAt;
      const mine = ++token.current;
      waiting.current = true;

      const kinds = look === 'immersive' ? plannedKinds(formulaOf(asked), mode) : null;
      const own: Presentation = look === 'immersive' && !kinds ? 'quick' : look;
      setShown({ phase: 'rolling', roll: asked, mode, answered: false, slow: false, look: own });
      let acknowledgedMs = 0;
      requestAnimationFrame(() => (acknowledgedMs = performance.now() - startedAt));
      // The request first, the show after: the throw never delays the roll
      const answer = askServer(asked, mode, { network, luck });
      const tray = kinds ? renderer.current : null;
      try {
        if (kinds) tray?.start(kinds, mine * 101 + (Date.now() % 997));
        else renderer.current?.clear();
      } catch {
        tray?.clear();
      }
      timers.current.push(
        setTimeout(
          () => setShown((s) => (s.phase === 'rolling' && !s.answered ? { ...s, slow: true } : s)),
          SLOW_MS,
        ),
      );

      void answer.then((given) => {
        if (mine !== token.current) return;
        waiting.current = false;
        if (given.status !== 'done') {
          // Nothing to suspend: an error shows as soon as it is known
          stopTimers();
          renderer.current?.clear();
          setShown(
            given.status === 'refused'
              ? { phase: 'refused', roll: asked, retryAfter: given.retryAfter }
              : { phase: given.status, roll: asked, mode },
          );
          return;
        }
        const answeredMs = performance.now() - startedAt;
        const { result } = given;
        held.current = {
          token: mine,
          done: { id: mine, roll: asked, mode, result, local: false, to },
          startedAt,
          answeredMs,
          acknowledgedMs,
          look: own,
        };
        const ms = landingMs(own, {
          waited: answeredMs,
          sinceLastResult: startedAt - last.current.shownAt,
        });
        if (ms === 0) return reveal();
        setShown((s) => (s.phase === 'rolling' ? { ...s, answered: true } : s));
        const dice = tray ? tableDice(result) : null;
        if (!tray || !dice) {
          timers.current.push(setTimeout(reveal, ms));
          return;
        }
        try {
          tray.land(dice, ms, {
            critical: result.markers?.critical,
            onLanded: () => held.current?.token === mine && reveal(),
          });
          if (sound) playHits(tray.hitsOf(), ms);
        } catch {
          tray.clear();
        }
        // The dice may stop (a hidden tab, a lost context): the result still comes
        timers.current.push(setTimeout(reveal, ms + 250));
      });
      return true;
    },
    [look, luck, network, renderer, reveal, sound, to],
  );

  /** After a failure, and only when asked. */
  const rollHere = useCallback((asked: LabRoll, mode: RollMode) => {
    const done: DoneRoll = {
      id: ++token.current,
      roll: asked,
      mode,
      result: rollOnDevice(asked, mode),
      local: true,
      to: 'only you',
    };
    setShown({ phase: 'result', done });
    setHistory((entries) => [done, ...entries].slice(0, 20));
  }, []);

  return { shown, history, critical, markCritical, roll, reveal, rollHere, ignoredTaps, timing };
}

export type RollFlow = ReturnType<typeof useRollFlow>;

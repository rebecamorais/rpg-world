import { type Presentation, landingMs } from './roll-presentation';

/*
 * One roll at a time, from the press to the number, for any screen and any game system. It asks at
 * once, holds the answer while the dice land, and hands each result over exactly once. It knows no
 * rule, no route and no React: the caller says how to ask and what a result is.
 */

export type RollAnswer<Roll> =
  | { status: 'done'; roll: Roll }
  /** Said no: nothing was rolled. */
  | { status: 'refused'; code: string; retryAfter?: number }
  /** No usable answer. Whether it was rolled is not known, so nobody may say it wasn't. */
  | { status: 'unknown' };

export type RollState<Request, Roll> =
  | { phase: 'idle' }
  /** `answered`: the result is here and only the landing is left, so it can be skipped. */
  | {
      phase: 'rolling';
      id: string;
      request: Request;
      look: Presentation;
      answered: boolean;
      slow: boolean;
      /** For what is drawn landing on it. Nothing may write it down before the result. */
      landing?: { roll: Roll; ms: number };
    }
  | { phase: 'result'; request: Request; roll: Roll }
  /** `checking`: asking for the lost answer again, which never rolls. */
  | { phase: 'unknown'; request: Request; checking: boolean }
  | { phase: 'refused'; request: Request; code: string; retryAfter?: number };

interface RollInfo {
  /** The answer had been lost, and `onNoResult` already said so. */
  recovered: boolean;
  /** Another roll was made in the meantime: this one is only for the record. */
  outdated: boolean;
}

export interface RollHandlers<Request, Roll> {
  /** Once per roll, when its number appears (or the screen is gone): the history, the marks. */
  onResult: (request: Request, roll: Roll, info: RollInfo) => void;
  /** The roll gave no result, or none yet. */
  onNoResult?: (request: Request) => void;
}

interface Job<Request, Roll> {
  id: string;
  request: Request;
  look: Presentation;
  startedAt: number;
  /** From the last result shown to this press. */
  sinceLast: number;
  /** This roll as heard on the party's channel, which may come before the answer, or instead. */
  heard: Roll | null;
  delivered: boolean;
}

/** When the wait needs words. */
const SLOW_MS = 1_000;
/** Two presses of the same button closer than this are one intention. */
const DOUBLE_PRESS_MS = 450;

export function createRollController<Request extends { what: string }, Roll>({
  recall,
  onSettled,
  newId = () => crypto.randomUUID(),
  now = () => performance.now(),
}: {
  /** Asks for the answer to a request again, without rolling; null when nobody has it. */
  recall: (requestId: string) => Promise<RollAnswer<Roll> | null>;
  /** What became of this request is now known: its result, or that it was refused. */
  onSettled?: (requestId: string) => void;
  newId?: () => string;
  now?: () => number;
}) {
  type J = Job<Request, Roll>;
  let state: RollState<Request, Roll> = { phase: 'idle' };
  let handlers: RollHandlers<Request, Roll> | null = null;
  let attached = true;
  let current: J | null = null;
  let held: { job: J; roll: Roll } | null = null;
  let last = { what: '', at: -Infinity };
  let shownAt = -Infinity;
  let timers: ReturnType<typeof setTimeout>[] = [];
  const listeners = new Set<() => void>();

  const set = (next: RollState<Request, Roll>) => {
    state = next;
    for (const listener of listeners) listener();
  };
  const stopTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };

  const deliver = (job: J, roll: Roll, recovered = false) => {
    if (job.delivered) return;
    job.delivered = true;
    if (job === current) shownAt = now();
    onSettled?.(job.id);
    // A roll recovered after another one took the screen still goes to the history
    if (job === current) set({ phase: 'result', request: job.request, roll });
    handlers?.onResult(job.request, roll, { recovered, outdated: job !== current });
  };

  /** Shows the held result now, whoever asks first: the timer, a press to skip, or leaving. */
  const reveal = () => {
    if (!held) return;
    const { job, roll } = held;
    held = null;
    stopTimers();
    deliver(job, roll);
  };

  const refuse = (job: J, { code, retryAfter }: { code: string; retryAfter?: number }) => {
    onSettled?.(job.id);
    set({
      phase: 'refused',
      request: job.request,
      code,
      ...(retryAfter !== undefined && { retryAfter }),
    });
  };

  /** Looks for the lost answer. It never asks for a new roll. */
  const look = async (job: J) => {
    set({ phase: 'unknown', request: job.request, checking: true });
    const answer = await recall(job.id).catch(() => null);
    if (job.delivered) return;
    if (answer?.status === 'done') return deliver(job, answer.roll, true);
    // The party's copy has no warnings, so it is only the second choice
    if (job.heard) return deliver(job, job.heard, true);
    if (job !== current) return;
    if (answer?.status === 'refused') return refuse(job, answer);
    set({ phase: 'unknown', request: job.request, checking: false });
  };

  const settle = (job: J, answer: RollAnswer<Roll>) => {
    stopTimers();
    if (answer.status === 'done') {
      held = { job, roll: answer.roll };
      const ms = landingMs(job.look, now() - job.startedAt, job.sinceLast);
      if (ms === 0 || !attached) return reveal();
      set({
        phase: 'rolling',
        id: job.id,
        request: job.request,
        look: job.look,
        answered: true,
        slow: false,
        landing: { roll: answer.roll, ms },
      });
      // A timer, never the end of an animation: those don't run in a hidden tab
      timers.push(setTimeout(reveal, ms));
      return;
    }
    if (answer.status === 'refused') {
      refuse(job, answer);
      handlers?.onNoResult?.(job.request);
      return;
    }
    handlers?.onNoResult?.(job.request);
    void look(job);
  };

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    setHandlers(next: RollHandlers<Request, Roll>) {
      handlers = next;
    },

    /**
     * Rolls, unless one is on its way or this press repeats the last. Pressing something else
     * while dice land shows their result and goes on. False when the press was not taken.
     */
    roll(
      request: Request,
      {
        look,
        ask,
        deliberate = false,
      }: {
        look: Presentation;
        ask: (requestId: string) => Promise<RollAnswer<Roll>>;
        /** From a button that only follows a lost answer, so it can't be a double press. */
        deliberate?: boolean;
      },
    ): boolean {
      const at = now();
      if (state.phase === 'rolling' && !state.answered) return false;
      if (held?.job.request.what === request.what) return false;
      const repeated = last.what === request.what && at - last.at < DOUBLE_PRESS_MS;
      if (repeated && !deliberate) return false;
      reveal();
      last = { what: request.what, at };
      const job: J = {
        id: newId(),
        request,
        look,
        startedAt: at,
        sinceLast: at - shownAt,
        heard: null,
        delivered: false,
      };
      current = job;
      set({ phase: 'rolling', id: job.id, request, look, answered: false, slow: false });
      timers.push(
        setTimeout(() => {
          if (state.phase === 'rolling' && !state.answered) set({ ...state, slow: true });
        }, SLOW_MS),
      );
      void ask(job.id).then(
        (answer) => settle(job, answer),
        () => settle(job, { status: 'unknown' }),
      );
      return true;
    },

    reveal,

    /** Looks again, unless it already is. */
    async check() {
      if (current && state.phase === 'unknown' && !state.checking) await look(current);
    },

    /**
     * A roll sent before the page was loaded again: its answer is looked for, never rolled. Only
     * on a screen where nothing has been rolled yet.
     */
    resume(id: string, request: Request) {
      if (state.phase !== 'idle') return;
      current = {
        id,
        request,
        look: 'instant',
        startedAt: now(),
        sinceLast: Infinity,
        heard: null,
        delivered: false,
      };
      void look(current);
    },

    /**
     * A roll of this person heard on the party's channel. True when it is the one on screen: it is
     * kept back while its dice are in the air, and is the answer when the real one got lost.
     */
    heard(requestId: string | undefined, roll: Roll): boolean {
      if (!current || !requestId || requestId !== current.id) return false;
      if (current.delivered || held) return true;
      if (state.phase === 'unknown' && !state.checking) deliver(current, roll, true);
      else current.heard = roll;
      return true;
    },

    /**
     * The screen's lifetime. Once it is gone nothing is animated: the held result, and any answer
     * still on its way, go straight to `onResult`.
     */
    attach() {
      attached = true;
      return () => {
        attached = false;
        reveal();
      };
    },
  };
}

import type { PlayChanges } from '@shared/systems/dnd5e/play-changes';

import { type SheetChanges as Changes, MERGED_BY_KEY } from './character-changes';

/** `play` without the counts `later` also writes, alone or with their whole field. */
export function withoutLaterPlay(play: PlayChanges, later: Changes): PlayChanges | undefined {
  const { spellSlotsUsed, resourcesUsed, hitDiceSpent, hitDiceSpentByDie, spellPointsCurrent } =
    play;
  const left: PlayChanges = {};
  const slots = later.spellSlots ? {} : without(spellSlotsUsed, later.play?.spellSlotsUsed);
  if (Object.keys(slots).length > 0) left.spellSlotsUsed = slots;
  const boxes = without(without(resourcesUsed, later.resources), later.play?.resourcesUsed);
  if (Object.keys(boxes).length > 0) left.resourcesUsed = boxes;
  if (hitDiceSpent !== undefined && !later.hitDice && later.play?.hitDiceSpent === undefined) {
    left.hitDiceSpent = hitDiceSpent;
    if (hitDiceSpentByDie) left.hitDiceSpentByDie = hitDiceSpentByDie;
  }
  if (
    spellPointsCurrent !== undefined &&
    !later.spellPoints &&
    later.play?.spellPointsCurrent === undefined
  ) {
    left.spellPointsCurrent = spellPointsCurrent;
  }
  return Object.keys(left).length > 0 ? left : undefined;
}

const without = (counts: Record<string, number> = {}, later: object = {}) =>
  Object.fromEntries(Object.entries(counts).filter(([key]) => !Object.hasOwn(later, key)));

/** Both, each count from the later one that has it. A whole field sent later takes its counts. */
function mergePlay(earlier: Changes, later: Changes): PlayChanges | undefined {
  const kept = earlier.play && withoutLaterPlay(earlier.play, later);
  if (!kept || !later.play) return kept ?? later.play;
  const merged: PlayChanges = { ...kept, ...later.play };
  for (const key of ['spellSlotsUsed', 'resourcesUsed'] as const) {
    if (kept[key] && later.play[key]) merged[key] = { ...kept[key], ...later.play[key] };
  }
  return merged;
}

/** `later` on top of `earlier`; the maps the server merges key by key are merged the same way. */
export function mergeChanges(earlier: Changes, later: Changes): Changes {
  const merged: Record<string, unknown> = { ...earlier, ...later };
  for (const key of MERGED_BY_KEY) {
    if (earlier[key] && later[key]) merged[key] = { ...earlier[key], ...later[key] };
  }
  const play = mergePlay(earlier, later);
  if (play) merged.play = play;
  else delete merged.play;
  return merged as Changes;
}

interface Batch {
  changes: Changes;
  waiters: { resolve: () => void; reject: (error: unknown) => void }[];
}

/**
 * Sends changes one request at a time: the server rewrites the sheet's data on each save, so two in
 * flight together could undo each other. What comes in while one is in flight joins a single
 * batch, sent when it ends. `flush` sends that batch at once, for a page that is going away.
 */
export class SaveBatcher {
  private inFlight = false;
  private next: Batch | null = null;
  private idle: (() => void)[] = [];

  constructor(
    private readonly send: (changes: Changes) => Promise<unknown>,
    /** Called once per failed request, whatever the number of changes in it. */
    private readonly onError: (error: unknown) => void,
  ) {}

  push(changes: Changes): Promise<void> {
    return new Promise((resolve, reject) => {
      this.next = this.next
        ? { ...this.next, changes: mergeChanges(this.next.changes, changes) }
        : { changes, waiters: [] };
      this.next.waiters.push({ resolve, reject });
      if (!this.inFlight) this.run();
    });
  }

  /** Sends what is waiting now, without waiting for the request in flight. */
  flush(): void {
    const batch = this.next;
    if (!batch) return;
    this.next = null;
    void this.deliver(batch);
  }

  /**
   * Resolves once nothing is in flight or waiting: a fetch made before that would bring back the
   * sheet without the changes still on their way, and another save could undo them.
   */
  settled(): Promise<void> {
    if (!this.inFlight && !this.next) return Promise.resolve();
    return new Promise((resolve) => this.idle.push(resolve));
  }

  private run(): void {
    const batch = this.next;
    if (!batch) {
      const idle = this.idle;
      this.idle = [];
      for (const resolve of idle) resolve();
      return;
    }
    this.next = null;
    this.inFlight = true;
    void this.deliver(batch).finally(() => {
      this.inFlight = false;
      this.run();
    });
  }

  private async deliver(batch: Batch): Promise<void> {
    try {
      await this.send(batch.changes);
      for (const waiter of batch.waiters) waiter.resolve();
    } catch (error) {
      this.onError(error);
      for (const waiter of batch.waiters) waiter.reject(error);
    }
  }
}

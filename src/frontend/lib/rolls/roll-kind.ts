import { type HistoryEntry, REVEALED } from './roll-history';

/** What a line of the history is told apart by. */
export type RollKind = HistoryEntry['type'] | 'healing' | 'revealed';

/** Healing rolls like damage (`type`); only its `what` says so: `action:<id>:healing`, `spell:<key>:healing:<line>:<slot>`. */
const HEALING = /^(?:action:.+:healing|spell:.+:healing:\d+:\d+)$/;

export function rollKind({ type, what }: Pick<HistoryEntry, 'type' | 'what'>): RollKind {
  if (what === REVEALED) return 'revealed';
  return type === 'damage' && HEALING.test(what) ? 'healing' : type;
}

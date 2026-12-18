import type { RollMode, RollResult, RollType } from '@shared/dice/roll';

import { PENDING_PREFIX, tabStorage } from './pending-roll';

/*
 * The roll history of the Battle tab (rolls design, section 10; plan of #366, decision 8): only in
 * this browser, per account, the newest 100 of the last 7 days. Nothing here is a record: the
 * server keeps no roll. Every read and write survives a blocked or full `localStorage`.
 */

export const HISTORY_LIMIT = 100;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const VERSION = 1;

const HISTORY_PREFIX = 'rpgworld:rolls:';
export const TARGET_PREFIX = 'rpgworld:roll-target:';
export const HIDDEN_PREFIX = 'rpgworld:roll-hidden:';

/** The account's key, or the demo's (no account). */
export const historyKey = (userId: string | null) => `${HISTORY_PREFIX}${userId ?? 'demo'}`;

interface HistoryWarning {
  code: string;
  [detail: string]: unknown;
}

/** The `what` of a hidden roll the GM showed: the party hears the total, never what it was. */
export const REVEALED = 'revealed';

export interface HistoryEntry {
  /** The `rollId`, or `local:<uuid>` for a local roll. */
  id: string;
  /** On this account's rolls heard from the party: which press it was, in whatever tab. */
  requestId?: string;
  /** When it was rolled (ms). */
  at: number;
  /** Rolled here, or heard from the party's channel. */
  origin: 'own' | 'party';
  /** Rolled in this browser, never checked by the server. */
  local: boolean;
  partyId?: string;
  characterId?: string | null;
  /** The names, as they were when the roll came: who rolled, and for which character. */
  who: { actor?: string; character?: string; gm?: boolean };
  what: string;
  type: RollType;
  mode: RollMode;
  parts: RollResult['parts'];
  markers?: RollResult['markers'];
  total: number;
  displayTotal: number;
  /** Only on this person's own rolls. */
  warnings?: HistoryWarning[];
  published?: boolean;
  label?: string;
  itemRef?: string;
  critRange?: { from: number; rule: string };
  /** A GM's roll the party was not shown. */
  hidden?: boolean;
  /** What reveals its total, and until when (ms); only on one's own hidden roll. */
  receipt?: { token: string; until: number };
  /** Its total was shown to the party, from this browser. */
  revealed?: boolean;
}

type StorageSource = () => Storage | null;

/** The browser's storage, or null when the browser refuses it (private mode, blocked). */
export const browserStorage: StorageSource = () =>
  typeof window === 'undefined' ? null : window.localStorage;

function storageOf(source: StorageSource): Storage | null {
  try {
    return source();
  } catch {
    return null;
  }
}

function parse(text: string | null): HistoryEntry[] {
  if (!text) return [];
  try {
    const data = JSON.parse(text) as { v?: unknown; entries?: unknown };
    return data?.v === VERSION && Array.isArray(data.entries)
      ? (data.entries as HistoryEntry[])
      : [];
  } catch {
    return [];
  }
}

/** One account's history in one storage. */
export function rollHistory(source: StorageSource, key: string, now: () => number = Date.now) {
  const fresh = (entries: HistoryEntry[]) => {
    let revealable = 0;
    return entries
      .filter((entry) => now() - entry.at <= MAX_AGE_MS)
      .sort((a, b) => b.at - a.at)
      .map((entry): HistoryEntry => {
        // Past its time a receipt reveals nothing: the roll stays, without the offer
        if (!entry.receipt || now() < entry.receipt.until) return entry;
        const { receipt: _, ...rest } = entry;
        return rest;
      })
      .filter(
        // A busy table doesn't push out a hidden roll the GM may still reveal
        (entry, i) =>
          i < HISTORY_LIMIT || (entry.receipt && !entry.revealed && ++revealable <= HISTORY_LIMIT),
      );
  };

  /** The entries as stored, or null when the storage can't be read. */
  const load = (): HistoryEntry[] | null => {
    const storage = storageOf(source);
    if (!storage) return null;
    try {
      return parse(storage.getItem(key));
    } catch {
      return null;
    }
  };

  let writable = true;
  const save = (entries: HistoryEntry[]) => {
    const storage = storageOf(source);
    if (!storage) return;
    try {
      storage.setItem(key, JSON.stringify({ v: VERSION, entries }));
      writable = true;
    } catch {
      writable = false;
    }
  };

  return {
    /** The entries, newest first; expired ones are dropped from the storage too. */
    read(): { entries: HistoryEntry[]; available: boolean } {
      const stored = load();
      if (stored === null) return { entries: [], available: false };
      const entries = fresh(stored);
      if (entries.length !== stored.length) save(entries);
      return { entries, available: writable };
    },

    /**
     * Adds a roll. The same `id` is kept once, and the private answer always wins over the
     * party's copy: the server publishes before it answers, so the event may come first, without
     * the warnings.
     */
    add(entry: HistoryEntry) {
      const stored = load() ?? [];
      const existing = stored.find((e) => e.id === entry.id);
      if (existing && existing.origin === 'own' && entry.origin === 'party') return;
      save(fresh([entry, ...stored.filter((e) => e.id !== entry.id)]));
    },
  };
}

/**
 * Deletes every roll history, saved roll target and hidden choice in this browser (`prefixes` narrows it):
 * on sign out, also those of another account that used the same browser without signing out.
 */
export function clearRollStorage(
  source: StorageSource = browserStorage,
  prefixes: readonly string[] = [HISTORY_PREFIX, TARGET_PREFIX, HIDDEN_PREFIX],
) {
  const storage = storageOf(source);
  if (!storage) return;
  try {
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(
      (key): key is string => !!key && prefixes.some((prefix) => key.startsWith(prefix)),
    );
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Nothing to clear in a storage the browser refuses
  }
}

/**
 * Sign out and account deletion: every roll history, saved target and hidden choice in this
 * browser, and the tab's rolls still waiting for an answer.
 */
export function clearAllRollStorage() {
  clearRollStorage();
  clearRollStorage(tabStorage, [PENDING_PREFIX]);
}

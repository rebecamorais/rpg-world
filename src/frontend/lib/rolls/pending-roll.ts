/*
 * The roll whose answer hasn't come, kept through a page reload: only which press it was, never a
 * number. In the tab's own storage (`sessionStorage`), so another tab doesn't take it for its own.
 */

/** As long as the server holds an answer (`RecentRolls`): past it there is nothing to find. */
export const PENDING_MS = 120_000;

export const PENDING_PREFIX = 'rpgworld:roll-pending:';

export const pendingKey = (userId: string, rollerId: string) =>
  `${PENDING_PREFIX}${userId}:${rollerId}`;

interface PendingRoll<Request> {
  /** The `requestId` sent to the server. */
  id: string;
  at: number;
  request: Request;
}

/** The tab's storage, or null when the browser refuses it (private mode, blocked). */
export const tabStorage = (): Storage | null =>
  typeof window === 'undefined' ? null : window.sessionStorage;

/** A browser that refuses the storage only loses this: the roll itself goes on. */
export function pendingRoll<Request extends { what: string }>(
  key: string,
  source: () => Storage | null = tabStorage,
  now: () => number = Date.now,
) {
  const read = (): PendingRoll<Request> | null => {
    try {
      const saved = JSON.parse(source()?.getItem(key) ?? 'null') as PendingRoll<Request> | null;
      if (typeof saved?.id !== 'string' || typeof saved.request?.what !== 'string') return null;
      return now() - saved.at <= PENDING_MS ? saved : null;
    } catch {
      return null;
    }
  };
  return {
    read,
    save(id: string, request: Request) {
      try {
        source()?.setItem(key, JSON.stringify({ id, at: now(), request }));
      } catch {
        // Nothing to come back to after a reload
      }
    },
    /** Its answer came; a newer roll's stays. */
    clear(id: string) {
      try {
        if (read()?.id === id) source()?.removeItem(key);
      } catch {
        // Nothing to clear
      }
    },
  };
}

import { HIDDEN_PREFIX, browserStorage } from './roll-history';

/*
 * Whether a GM's next roll at a party is hidden (plan of #367, decision 7). Off at first; once on,
 * it stays on for that party in this browser, until signing out. Forgetting it on hides a roll that
 * can still be revealed; forgetting it off would show one.
 */

export const hiddenChoiceKey = (userId: string, partyId: string) =>
  `${HIDDEN_PREFIX}${userId}:${partyId}`;

/** What the storage refuses to keep still holds while the page is open. */
const kept = new Map<string, boolean>();

export function readHidden(key: string): boolean {
  if (kept.has(key)) return kept.get(key)!;
  try {
    return browserStorage()?.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function writeHidden(key: string, hidden: boolean) {
  try {
    browserStorage()!.setItem(key, hidden ? '1' : '0');
    kept.delete(key);
  } catch {
    kept.set(key, hidden);
  }
}

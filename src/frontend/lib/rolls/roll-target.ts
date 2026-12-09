import { TARGET_PREFIX } from './roll-history';

/*
 * Which party a roll goes to (rolls design, section 7, "Para qual mesa", F17; plan of #366,
 * decision 7). A party is only ever picked from the server's list; an old preference is only a
 * suggestion, never a target.
 */

export type RollTargetChoice = 'self' | string;

interface TargetOption {
  partyId: string;
  combat: boolean;
  inCombat: boolean;
}

/**
 * 1. what the person chose on this page, while it is still listed; 2. the party the sheet was
 * opened from (`?party=`), if listed; 3. exactly one party whose combat has this character;
 * otherwise only for me.
 */
export function pickTarget({
  chosenNow,
  navPartyId,
  targets,
}: {
  chosenNow?: RollTargetChoice | null;
  navPartyId?: string | null;
  targets: readonly TargetOption[];
}): RollTargetChoice {
  const listed = (partyId: string | null | undefined) =>
    !!partyId && targets.some((t) => t.partyId === partyId);
  if (chosenNow === 'self') return 'self';
  if (listed(chosenNow)) return chosenNow!;
  if (listed(navPartyId)) return navPartyId!;
  const fighting = targets.filter((t) => t.inCombat);
  return fighting.length === 1 ? fighting[0].partyId : 'self';
}

/** The last party chosen, shown as "last time", only while it is still listed. */
export function suggestedTarget(
  preference: string | null,
  targets: readonly { partyId: string }[],
): string | null {
  return preference && targets.some((t) => t.partyId === preference) ? preference : null;
}

export const targetPreferenceKey = (userId: string, characterId: string) =>
  `${TARGET_PREFIX}${userId}:${characterId}`;

type StorageSource = () => Storage | null;

export function readTargetPreference(
  source: StorageSource,
  userId: string,
  characterId: string,
): string | null {
  try {
    return source()?.getItem(targetPreferenceKey(userId, characterId)) ?? null;
  } catch {
    return null;
  }
}

export function writeTargetPreference(
  source: StorageSource,
  userId: string,
  characterId: string,
  partyId: string,
) {
  try {
    source()?.setItem(targetPreferenceKey(userId, characterId), partyId);
  } catch {
    // Without storage there is no suggestion next time; nothing else changes
  }
}

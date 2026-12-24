import type { Edition } from './content/editions';
import { effectiveState } from './sheet-values';

export const HIT_DIE_OPTIONS = ['d6', 'd8', 'd10', 'd12'] as const;
export type HitDie = (typeof HIT_DIE_OPTIONS)[number];

/**
 * Hit dice as the sheet stores them: the die and how many were spent. How many are left is never
 * stored, it follows the level (`hitDiceRemaining`), so a level change leaves what was spent alone.
 */
export interface HitDice {
  die?: HitDie;
  spent: number;
  /**
   * What was spent of each die, on a sheet whose classes have different ones. `spent` stays the
   * sum, so whoever only knows the total (an app from before this, a sheet joined again) still reads
   * a right one; `hitDiceByPool` settles the two when they differ.
   */
  spentByDie?: Partial<Record<HitDie, number>>;
}

/**
 * How sheets saved before 2026-11 keep it: `total` with the die at its end (`5d10`, `1d8`) and
 * `current`, the dice left. A copy cached on the client may still hold it.
 */
export interface LegacyHitDice {
  total: string;
  current: number;
}

const LEGACY_DIE = /(d6|d8|d10|d12)$/;

const isHitDie = (die: unknown): die is HitDie => HIT_DIE_OPTIONS.includes(die as HitDie);
const wholeFromZero = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(Math.trunc(value), 0) : 0;

function readByDie(raw: unknown): HitDice['spentByDie'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const known = Object.entries(raw).filter(([die]) => isHitDie(die));
  if (known.length === 0) return undefined;
  return Object.fromEntries(known.map(([die, spent]) => [die, wholeFromZero(spent)]));
}

/**
 * The sheet's hit dice in the stored shape, whichever shape they came in. In the legacy one what
 * was spent is worked out from the dice left at `level`. Without a die there is no `die` key.
 */
export function readHitDice(
  raw: HitDice | LegacyHitDice | undefined | null,
  level: number,
): HitDice {
  if (!raw) return { spent: 0 };

  // Read field by field: the value comes from storage or the network, whatever its type says
  const { die, spent, spentByDie, total, current }: Partial<HitDice & LegacyHitDice> = raw;

  if (spent !== undefined || die !== undefined) {
    const byDie = readByDie(spentByDie);
    return {
      ...(isHitDie(die) && { die }),
      spent: wholeFromZero(spent),
      ...(byDie && { spentByDie: byDie }),
    };
  }

  const legacyDie = typeof total === 'string' ? total.match(LEGACY_DIE)?.[1] : undefined;
  return {
    ...(isHitDie(legacyDie) && { die: legacyDie }),
    spent: typeof current === 'number' ? wholeFromZero(level - current) : 0,
  };
}

/** Hit dice left to spend, between 0 and the level. A sheet that never set them has them all. */
export function hitDiceRemaining(
  hitDice: HitDice | LegacyHitDice | undefined | null,
  level: number,
): number {
  return level - effectiveState(readHitDice(hitDice, level).spent, level);
}

/** The die's sides (`d10` → 10), or null without a die. */
export function hitDieSides(hitDice: HitDice | LegacyHitDice | undefined | null): number | null {
  const { die } = readHitDice(hitDice, 0);
  return die ? Number(die.slice(1)) : null;
}

/**
 * Hit dice a long rest gives back at `level`. 2014 (SRD 5.1 "Resting"): half the total, minimum
 * one. 2024 (SRD 5.2.1 "Long Rest"): all of them. A sheet without an edition follows 2014.
 */
export function longRestHitDice(level: number, edition: Edition | undefined): number {
  return edition === '2024' ? level : Math.max(1, Math.floor(level / 2));
}

/*
 * Several classes (docs/plans/2026-12-19-multiclasse.md, phase 3). "If the Hit Dice are the same die
 * type, you can simply pool them together. [...] If your classes give you Hit Dice of different
 * types, keep track of them separately" (SRD 5.1, "Multiclassing"; the same in SRD 5.2.1).
 */

/** The dice of one type a sheet has. */
export interface HitDicePool {
  die: HitDie;
  total: number;
}

/** One pool per type of die, in the order of the classes: the initial class's is the first. */
export function hitDicePools(classes: readonly { die: HitDie; level: number }[]): HitDicePool[] {
  const pools: HitDicePool[] = [];
  for (const { die, level } of classes) {
    const pool = pools.find((entry) => entry.die === die);
    if (pool) pool.total += level;
    else pools.push({ die, total: level });
  }
  return pools;
}

/**
 * How many of each pool were spent, as the sheet shows it: never more than the pool has. Spent dice
 * that belong to no pool are taken from the first ones with room, the initial class's before the
 * others: all of them on a sheet saved before the count by type, the ones of a die the class no
 * longer has, and what an older app added to `spent`. What it took off comes out of the last ones.
 */
export function hitDiceByPool(
  hitDice: HitDice | LegacyHitDice | undefined | null,
  pools: readonly HitDicePool[],
): (HitDicePool & { spent: number })[] {
  const level = pools.reduce((sum, { total }) => sum + total, 0);
  const { spent, spentByDie = {} } = readHitDice(hitDice, level);
  const inPools = pools.reduce((sum, { die }) => sum + (spentByDie[die] ?? 0), 0);
  const result = pools.map(({ die, total }) => ({
    die,
    total,
    spent: effectiveState(spentByDie[die], total),
  }));

  let loose = spent - inPools;
  for (const pool of loose > 0 ? result : [...result].reverse()) {
    const change =
      loose > 0 ? Math.min(loose, pool.total - pool.spent) : -Math.min(-loose, pool.spent);
    pool.spent += change;
    loose -= change;
  }
  return result;
}

/**
 * The hit dice to save for these pools. One pool is saved as a sheet of one class always was, and a
 * count by type already there stays: one pool is also what a sheet shows while its classes can't be
 * read, and `hitDiceByPool` settles the difference.
 */
function savedPools(
  hitDice: HitDice | LegacyHitDice | undefined | null,
  pools: readonly (HitDicePool & { spent: number })[],
): HitDice {
  const { die, spentByDie } = readHitDice(hitDice, 0);
  return {
    ...(die && { die }),
    ...(spentByDie && { spentByDie }),
    spent: pools.reduce((sum, pool) => sum + pool.spent, 0),
    ...(pools.length > 1 && {
      spentByDie: Object.fromEntries(pools.map((pool) => [pool.die, pool.spent])),
    }),
  };
}

/** `spent` as the dice spent of one type; the other types stay. */
export const spendHitDice = (
  hitDice: HitDice | LegacyHitDice | undefined | null,
  pools: readonly HitDicePool[],
  die: HitDie,
  spent: number,
): HitDice =>
  savedPools(
    hitDice,
    hitDiceByPool(hitDice, pools).map((pool) => (pool.die === die ? { ...pool, spent } : pool)),
  );

const sides = (die: HitDie) => Number(die.slice(1));

/**
 * `count` spent dice back. Which ones is the player's choice; the biggest come first, the ones worth
 * the most HP, and the sheet lets them change it.
 */
export function recoverHitDice(
  hitDice: HitDice | LegacyHitDice | undefined | null,
  pools: readonly HitDicePool[],
  count: number,
): HitDice {
  const after = hitDiceByPool(hitDice, pools);
  let left = count;
  for (const pool of [...after].sort((a, b) => sides(b.die) - sides(a.die))) {
    const back = Math.min(left, pool.spent);
    pool.spent -= back;
    left -= back;
  }
  return savedPools(hitDice, after);
}

import fc from 'fast-check';

import { COINS, type Coin, type Coins } from '@shared/systems/dnd5e/coins';
import type { ClassSpellcasting } from '@shared/systems/dnd5e/content/class.schema';
import { EDITIONS, type Edition } from '@shared/systems/dnd5e/content/editions';

/*
 * Generators for property tests of the D&D 5e rules (fast-check), and the run settings they share.
 *
 * Every run uses a fixed seed and few runs, so CI is fast and a failure is the same on every
 * machine. To explore more cases locally, change the seed or raise the runs:
 *
 *   FC_SEED=123 FC_NUM_RUNS=2000 npx vitest run --config ./test/vitest.config.unit.ts <file>
 *
 * A failing property prints its counterexample with the seed and the shrink path:
 *
 *   Property failed after 1 tests
 *   { seed: 20261203, path: "2:1:0", endOnFailure: true }
 *   Counterexample: [...]
 *
 * To replay exactly that case, paste that object as the options of the failing `fc.assert`:
 *
 *   fc.assert(property, { seed: 20261203, path: '2:1:0', endOnFailure: true });
 *
 * (or run the file again with `FC_SEED=<seed>`: same seed, same cases).
 */

const DEFAULT_SEED = 20261203;
const DEFAULT_NUM_RUNS = 100;

const fromEnv = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isInteger(value) ? value : fallback;
};

fc.configureGlobal({
  seed: fromEnv('FC_SEED', DEFAULT_SEED),
  numRuns: fromEnv('FC_NUM_RUNS', DEFAULT_NUM_RUNS),
});

/** A character level the rules cover: 1 to 20. */
export const level = () => fc.integer({ min: 1, max: 20 });

/** Any whole level, also below 1 and above 20, for functions that must clamp it. */
export const anyLevel = () => fc.integer({ min: -10, max: 1000 });

/** How a class gains spell slots (the part of a class that `slotMaximums` reads). */
export const casterProgression = () =>
  fc.constantFrom<ClassSpellcasting['progression']>('full', 'half', 'half-round-up', 'pact');

export const edition = () => fc.constantFrom<Edition>(...EDITIONS);

/** The SRD book of each edition, as spell keys carry it. */
const EDITION_SOURCE: Record<Edition, string> = { '2014': 'srd-5.1', '2024': 'srd-5.2' };

/** A spell key from the SRD of `of` (or of either edition). */
export const spellKeyOf = (of?: Edition) =>
  fc
    .tuple(of ? fc.constant(of) : edition(), fc.nat(999))
    .map(([ed, n]) => `dnd5e:${EDITION_SOURCE[ed]}:spell:spell-${n}`);

/** A spell key no edition claims: homebrew, an unknown book or not a key at all. */
export const foreignSpellKey = () =>
  fc.oneof(
    fc.nat(999).map((n) => `dnd5e:homebrew:spell:spell-${n}`),
    fc.constant('dnd5e:srd-5.1:item:rope'),
    fc.string({ maxLength: 12 }),
  );

/** Hit points as a sheet may hold them, the current ones even above the maximum. */
export const hitPoints = () =>
  fc.record({
    hpCurrent: fc.nat(400),
    hpMax: fc.nat(300),
    hpTemp: fc.option(fc.nat(100), { nil: undefined }),
    deathSaves: fc.record({ successes: fc.nat(3), failures: fc.nat(3) }),
  });

export const coin = () => fc.constantFrom<Coin>(...COINS);

/** A purse with up to `max` of each coin. */
export const coinPurse = (max = 200) =>
  fc.record<Coins>({
    cp: fc.nat(max),
    sp: fc.nat(max),
    ep: fc.nat(max),
    gp: fc.nat(max),
    pp: fc.nat(max),
  });

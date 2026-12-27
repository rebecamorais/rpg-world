import * as fc from 'fast-check';
import { vi } from 'vitest';

// `server-only` throws outside a React Server Components bundle; tests import server modules directly.
vi.mock('server-only', () => ({}));

// Property tests (fast-check) run on a fixed seed with few runs, so CI is fast and a failure
// repeats on every machine. FC_SEED and FC_NUM_RUNS override them locally; see
// `test/helpers/dnd5e-arbitraries.ts` for how to replay a counterexample.
const DEFAULT_SEED = 20261203;
const DEFAULT_NUM_RUNS = 100;

const fromEnv = (name: string, fallback: number, { min }: { min: number }) => {
  const raw = process.env[name]?.trim();
  const value = raw ? Number(raw) : NaN;
  return Number.isInteger(value) && value >= min ? value : fallback;
};

fc.configureGlobal({
  seed: fromEnv('FC_SEED', DEFAULT_SEED, { min: Number.MIN_SAFE_INTEGER }),
  numRuns: fromEnv('FC_NUM_RUNS', DEFAULT_NUM_RUNS, { min: 1 }),
});

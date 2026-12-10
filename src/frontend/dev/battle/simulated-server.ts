/*
 * SIMULATED: stands in for `POST /api/rolls` in the Battle lab. It rolls with the app's own engine
 * (shared/dice), so a result has the real shape, but nothing is sent, saved or shown to a party.
 */
import { parse } from '@shared/dice/parse';
import { type RollMode, type RollResult, evaluate } from '@shared/dice/roll';

import { type LabRoll, TAGS } from './simulated-sheet';

export type Network = 'fast' | 'slow' | 'failed' | 'lost' | 'refused';

const LATENCY: Record<Network, number> = {
  fast: 120,
  slow: 1800,
  failed: 300,
  // The app waits 10 s; the lab gives up sooner so it can be tried
  lost: 3000,
  refused: 150,
};

export type Answer =
  | { status: 'done'; result: RollResult }
  | { status: 'failed' }
  | { status: 'lost' }
  | { status: 'refused'; retryAfter: number };

export type Luck = 'random' | 'natural20' | 'natural1';

export const formulaOf = (roll: LabRoll) => parse(roll.formula, { tags: Object.keys(TAGS) });

function rollNow(roll: LabRoll, mode: RollMode, luck: Luck): RollResult {
  const once = () =>
    evaluate(formulaOf(roll), { type: roll.type, mode, resolve: (tag) => TAGS[tag] });
  let result = once();
  // Testing aid: roll again until the asked natural comes up
  for (let i = 0; luck !== 'random' && result.markers && i < 20_000; i += 1) {
    if (result.markers[luck]) break;
    result = once();
  }
  return result;
}

let served = 0;
/** How many rolls the server made: the proof that a double tap rolls once. */
export const rollsServed = () => served;

export async function askServer(
  roll: LabRoll,
  mode: RollMode,
  { network, luck }: { network: Network; luck: Luck },
): Promise<Answer> {
  await new Promise((resolve) => setTimeout(resolve, LATENCY[network]));
  if (network === 'refused') return { status: 'refused', retryAfter: 12 };
  if (network === 'failed') return { status: 'failed' };
  served += 1;
  if (network === 'lost') return { status: 'lost' };
  return { status: 'done', result: rollNow(roll, mode, luck) };
}

/** A roll made in this browser after the server failed and the person asked: never at the table. */
export const rollOnDevice = (roll: LabRoll, mode: RollMode) => rollNow(roll, mode, 'random');

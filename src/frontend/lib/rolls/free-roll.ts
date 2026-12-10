import { DiceError } from '@shared/dice/errors';
import { format, parse } from '@shared/dice/parse';
import { type RollMode, evaluate } from '@shared/dice/roll';

import type { RollAnswer } from './roll-controller';
import type { HistoryEntry } from './roll-history';

const FREE = 'free:';

/**
 * A free roll with no character, made in this browser when there was no answer and the person asks.
 * Like the server, no tag resolves without a sheet.
 */
export function rollFreeHere(
  what: string,
  mode: RollMode,
  who: HistoryEntry['who'],
): RollAnswer<HistoryEntry> {
  try {
    const formula = parse(what.slice(FREE.length), { tags: [] });
    const result = evaluate(formula, {
      type: 'free',
      mode,
      resolve: () => {
        throw new Error('no character to resolve tags');
      },
    });
    return {
      status: 'done',
      roll: {
        id: `local:${crypto.randomUUID()}`,
        at: Date.now(),
        origin: 'own',
        local: true,
        who,
        what: `${FREE}${format(formula)}`,
        ...result,
        displayTotal: result.total,
      },
    };
  } catch (error) {
    if (!(error instanceof DiceError)) throw error;
    return { status: 'refused', code: 'roll_error_invalid_roll' };
  }
}

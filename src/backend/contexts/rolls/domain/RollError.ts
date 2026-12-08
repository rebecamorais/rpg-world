import { AppError, AppErrorKind } from '@backend/shared/domain/AppError';

export const RollErrorCodes = {
  /** The sheet can't be read by who asks, doesn't exist or was deleted. */
  CHARACTER_NOT_FOUND: 'roll_error_character_not_found',
  /** Actor, character, party and role together don't allow this target (design, section 7). */
  FORBIDDEN: 'roll_error_forbidden',
  /** `hidden` from anyone but the party's GM rolling to that party. */
  HIDDEN_FORBIDDEN: 'roll_error_hidden_forbidden',
  /** A sheet roll (save, skill, check, initiative) sent without a character. */
  CHARACTER_REQUIRED: 'roll_error_character_required',
  /** A `what` this route does not know. */
  UNKNOWN_ROLL: 'roll_error_unknown_roll',
  /** A `what` of a later step (actions, #365). */
  UNSUPPORTED: 'roll_error_unsupported',
  /** The dice engine refused the formula or the mode; `reason` is its code. */
  INVALID_ROLL: 'roll_error_invalid_roll',
  RATE_LIMITED: 'roll_error_rate_limited',
} as const;

export type RollErrorCode = (typeof RollErrorCodes)[keyof typeof RollErrorCodes];

// Codes not listed here are validation errors.
const ERROR_KINDS: Partial<Record<RollErrorCode, AppErrorKind>> = {
  [RollErrorCodes.CHARACTER_NOT_FOUND]: 'not_found',
  [RollErrorCodes.FORBIDDEN]: 'forbidden',
  [RollErrorCodes.HIDDEN_FORBIDDEN]: 'forbidden',
  [RollErrorCodes.RATE_LIMITED]: 'rate_limited',
};

export class RollError extends AppError {
  constructor(code: RollErrorCode, details?: Record<string, unknown>) {
    super(code, ERROR_KINDS[code], details);
    this.name = 'RollError';
  }
}

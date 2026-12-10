import { AppError, AppErrorKind } from '@backend/shared/domain/AppError';

export const RollErrorCodes = {
  /** The sheet can't be read by who asks, doesn't exist or was deleted. */
  CHARACTER_NOT_FOUND: 'roll_error_character_not_found',
  /** Actor, character, party and role together don't allow this target (design, section 7). */
  FORBIDDEN: 'roll_error_forbidden',
  /** `hidden` from anyone but the party's GM rolling to that party. */
  HIDDEN_FORBIDDEN: 'roll_error_hidden_forbidden',
  /** A sheet roll (save, skill, check, initiative, action) sent without a character. */
  CHARACTER_REQUIRED: 'roll_error_character_required',
  /** A `what` this route does not know. */
  UNKNOWN_ROLL: 'roll_error_unknown_roll',
  /** An action of the sheet that is not in its Battle: its item is not equipped, or gone. */
  ITEM_NOT_EQUIPPED: 'roll_error_item_not_equipped',
  /** The dice engine refused the formula or the mode; `reason` is its code. */
  INVALID_ROLL: 'roll_error_invalid_roll',
  /** No answer held for this request here; it may still have been rolled. */
  NOT_HELD: 'roll_error_not_held',
  /** A hidden roll of another person or party, or of someone who is no longer its GM. */
  REVEAL_FORBIDDEN: 'roll_error_reveal_forbidden',
  /** Not a receipt this server signed (or its key is gone). */
  RECEIPT_INVALID: 'roll_error_receipt_invalid',
  /** Genuine, but past its 12 hours. */
  RECEIPT_EXPIRED: 'roll_error_receipt_expired',
  RATE_LIMITED: 'roll_error_rate_limited',
} as const;

export type RollErrorCode = (typeof RollErrorCodes)[keyof typeof RollErrorCodes];

// Codes not listed here are validation errors.
const ERROR_KINDS: Partial<Record<RollErrorCode, AppErrorKind>> = {
  [RollErrorCodes.CHARACTER_NOT_FOUND]: 'not_found',
  [RollErrorCodes.NOT_HELD]: 'not_found',
  [RollErrorCodes.FORBIDDEN]: 'forbidden',
  [RollErrorCodes.HIDDEN_FORBIDDEN]: 'forbidden',
  [RollErrorCodes.REVEAL_FORBIDDEN]: 'forbidden',
  [RollErrorCodes.RATE_LIMITED]: 'rate_limited',
};

export class RollError extends AppError {
  constructor(code: RollErrorCode, details?: Record<string, unknown>) {
    super(code, ERROR_KINDS[code], details);
    this.name = 'RollError';
  }
}

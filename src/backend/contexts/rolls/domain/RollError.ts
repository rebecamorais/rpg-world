import { AppError, AppErrorKind } from '@backend/shared/domain/AppError';

export const RollErrorCodes = {
  /** The sheet can't be read by who asks, doesn't exist or was deleted. */
  CHARACTER_NOT_FOUND: 'roll_error_character_not_found',
  /** Actor, character, party and role together don't allow this target (design, section 7). */
  FORBIDDEN: 'roll_error_forbidden',
  /** `hidden` from anyone but the party's GM rolling to that party. */
  HIDDEN_FORBIDDEN: 'roll_error_hidden_forbidden',
  /** A sheet roll (save, skill, check, initiative, action, spell) sent without a character. */
  CHARACTER_REQUIRED: 'roll_error_character_required',
  /** A `what` this route does not know. */
  UNKNOWN_ROLL: 'roll_error_unknown_roll',
  /** An action of the sheet that is not in its Battle: its item is not equipped, or gone. */
  ITEM_NOT_EQUIPPED: 'roll_error_item_not_equipped',
  /** A homebrew item whose saved data is damaged: nothing rolls from it until it is fixed. */
  ITEM_DATA_INVALID: 'roll_error_item_data_invalid',
  /** A spell the sheet doesn't have, or one the actor can't read. */
  SPELL_NOT_KNOWN: 'roll_error_spell_not_known',
  /** A homebrew spell whose saved data is damaged: nothing rolls from it until it is fixed. */
  SPELL_DATA_INVALID: 'roll_error_spell_data_invalid',
  /** The sheet has no spellcasting ability (none saved, and its class doesn't cast). */
  NO_SPELLCASTING_ABILITY: 'roll_error_no_spellcasting_ability',
  /** A spell damage or healing line the spell's data doesn't have (or a spell with none). */
  SPELL_NO_MECHANICS: 'roll_error_spell_no_mechanics',
  /** A slot level the spell can't be cast at. */
  SPELL_SLOT_INVALID: 'roll_error_spell_slot_invalid',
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

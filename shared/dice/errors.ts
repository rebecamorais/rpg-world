/** Why the engine refused a formula or a roll. Screens and routes translate it by this code. */
export type DiceErrorCode =
  | 'syntax'
  | 'empty'
  | 'too-long'
  | 'too-many-terms'
  | 'bad-faces'
  | 'bad-quantity'
  | 'number-out-of-range'
  | 'unknown-tag'
  | 'too-many-dice-in-term'
  | 'too-many-dice'
  | 'principal-die-required'
  | 'mode-not-allowed'
  /** A saved formula whose syntax version (`v`) this code does not know. */
  | 'unknown-version';

export interface DiceErrorDetails {
  /** Where in the text the problem starts (0-based), when it comes from the text. */
  position?: number;
  /** The limit that was crossed. */
  limit?: number;
  /** The value that crossed it. */
  actual?: number;
  /** The tag that is not declared or could not be resolved. */
  tag?: string;
  /** A limit crossed only after a transformation (critical doubling, advantage's second d20). */
  after?: 'critical' | 'advantage';
}

/** The only error the engine throws for a bad formula or roll; it carries no text for people. */
export class DiceError extends Error {
  readonly code: DiceErrorCode;
  readonly details: DiceErrorDetails;

  constructor(code: DiceErrorCode, details: DiceErrorDetails = {}) {
    super(`dice: ${code}${details.position === undefined ? '' : ` at ${details.position}`}`);
    this.name = 'DiceError';
    this.code = code;
    this.details = details;
  }
}

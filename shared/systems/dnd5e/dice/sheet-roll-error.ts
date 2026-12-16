/** Why a `what` can't be rolled on this sheet; the route turns it into its own error. */
export type SheetRollErrorCode =
  | 'unknown-roll'
  | 'item-not-equipped'
  /** A homebrew item whose saved data no longer passes the schema. */
  | 'item-data-invalid'
  /** A spell the sheet doesn't have (or that the reader can't see). */
  | 'spell-not-known'
  /** A homebrew spell whose saved data no longer passes the schema. */
  | 'spell-data-invalid'
  /** No spellcasting ability: none saved, and the class doesn't cast. */
  | 'no-spellcasting-ability';

export class SheetRollError extends Error {
  constructor(readonly code: SheetRollErrorCode) {
    super(code);
    this.name = 'SheetRollError';
  }
}

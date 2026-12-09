/** Why a `what` can't be rolled on this sheet; the route turns it into its own error. */
export type SheetRollErrorCode = 'unknown-roll' | 'item-not-equipped';

export class SheetRollError extends Error {
  constructor(readonly code: SheetRollErrorCode) {
    super(code);
    this.name = 'SheetRollError';
  }
}

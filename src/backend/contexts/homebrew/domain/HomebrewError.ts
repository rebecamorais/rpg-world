import { AppError, type AppErrorKind } from '@backend/shared/domain/AppError';

export const HomebrewErrorCodes = {
  /** Not there, or someone else's: the answer is the same, so nothing leaks. */
  NOT_FOUND: 'homebrew_error_not_found',
  /** The person already has an active entry of this type with this name. */
  DUPLICATE_NAME: 'homebrew_error_duplicate_name',
  /** 200 active entries per person (1000 with the archived ones). */
  LIMIT_REACHED: 'homebrew_error_limit_reached',
  /** The entry changed after the form loaded it: saving would undo that change unseen. */
  STALE: 'homebrew_error_stale',
  /** An armor or shield sent as something else, as a tab from before armor existed does. */
  ARMOR_CATEGORY: 'homebrew_error_armor_category',
} as const;

export type HomebrewErrorCode = (typeof HomebrewErrorCodes)[keyof typeof HomebrewErrorCodes];

const KIND: Record<HomebrewErrorCode, AppErrorKind> = {
  homebrew_error_not_found: 'not_found',
  homebrew_error_duplicate_name: 'conflict',
  homebrew_error_limit_reached: 'conflict',
  homebrew_error_stale: 'conflict',
  homebrew_error_armor_category: 'validation',
};

export class HomebrewError extends AppError {
  constructor(code: HomebrewErrorCode) {
    super(code, KIND[code]);
    this.name = 'HomebrewError';
  }
}

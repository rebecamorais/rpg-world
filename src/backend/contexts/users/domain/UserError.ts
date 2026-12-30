import { AppError, AppErrorKind } from '@backend/shared/domain/AppError';

export const UserErrorCodes = {
  SIGNUP_REQUIRED_FIELDS: 'auth_error_signup_required_fields',
  SIGNUP_DUPLICATE_EMAIL: 'auth_error_signup_duplicate_email',
  AUTH_CODE_REQUIRED: 'auth_error_code_required',
  AUTH_LINK_EXPIRED: 'auth_error_link_expired',
  AUTH_PROVIDER_ERROR: 'auth_error_provider',
  AUTH_RATE_LIMITED: 'auth_error_rate_limited',
  AUTH_USER_NOT_FOUND: 'auth_error_user_not_found',
  SIGNIN_REQUIRED_FIELDS: 'auth_error_signin_required_fields',
  SIGNIN_INVALID_CREDENTIALS: 'auth_error_signin_invalid_credentials',
  SIGNIN_EMAIL_NOT_CONFIRMED: 'auth_error_signin_email_not_confirmed',
  SIGNIN_TOO_MANY_ATTEMPTS: 'auth_error_signin_too_many_attempts',
  SIGNIN_MAGIC_LINK_EMAIL_REQUIRED: 'auth_error_signin_magic_link_email_required',
  PASSWORD_LEAKED: 'auth_error_password_leaked',
  UPDATE_PASSWORD_REQUIRED: 'auth_error_update_password_required',
  UPDATE_PASSWORD_WEAK: 'auth_error_update_password_weak',
  UPDATE_PASSWORD_SAME: 'auth_error_update_password_same',
  UPDATE_PASSWORD_CURRENT_INVALID: 'auth_error_update_password_current_invalid',
  UPDATE_PASSWORD_NO_PASSWORD: 'auth_error_update_password_no_password',
  PROFILE_UPDATE_ID_REQUIRED: 'profile_error_update_id_required',
  PROFILE_GET_ID_REQUIRED: 'profile_error_get_id_required',
  PROFILE_USERNAME_TAKEN: 'profile_error_username_taken',
  PROFILE_USERNAME_INVALID: 'profile_error_username_invalid',
  PROFILE_AVATAR_INVALID: 'profile_error_avatar_invalid',
  AVATAR_UPLOAD_USERID_REQUIRED: 'storage_error_upload_avatar_userid_required',
  AVATAR_UPLOAD_SIZE_LIMIT: 'storage_error_upload_avatar_size_limit',
  AVATAR_UPLOAD_INVALID_TYPE: 'storage_error_upload_avatar_invalid_type',
  DELETION_USERNAME_MISMATCH: 'account_deletion_error_username_mismatch',
  DELETION_PASSWORD_INVALID: 'account_deletion_error_password_invalid',
  DELETION_LINK_INVALID: 'account_deletion_error_link_invalid',
  DELETION_TOO_SOON: 'account_deletion_error_too_soon',
  DELETION_TOO_MANY_ATTEMPTS: 'account_deletion_error_too_many_attempts',
} as const;

export type UserErrorCode = (typeof UserErrorCodes)[keyof typeof UserErrorCodes];

// Codes not listed here are validation errors.
const ERROR_KINDS: Partial<Record<UserErrorCode, AppErrorKind>> = {
  [UserErrorCodes.AUTH_USER_NOT_FOUND]: 'not_found',
  [UserErrorCodes.AUTH_RATE_LIMITED]: 'rate_limited',
  [UserErrorCodes.SIGNIN_TOO_MANY_ATTEMPTS]: 'rate_limited',
  [UserErrorCodes.DELETION_TOO_SOON]: 'rate_limited',
  [UserErrorCodes.DELETION_TOO_MANY_ATTEMPTS]: 'rate_limited',
};

export class UserError extends AppError {
  constructor(code: UserErrorCode, details?: Record<string, unknown>) {
    super(code, ERROR_KINDS[code], details);
    this.name = 'UserError';
  }
}

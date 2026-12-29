import { UserError, UserErrorCodes } from './UserError';

/** Knows the passwords that showed up in data leaks of other sites. */
export interface LeakedPasswordService {
  /** Whether the password is known to have leaked. False when it can't tell. */
  isLeaked(password: string): Promise<boolean>;
}

/**
 * For every password someone chooses here (sign-up, reset, change): a leaked one is the first an
 * attacker tries. Signing in with one that is already the account's is not refused.
 */
export async function refuseLeakedPassword(
  leakedPasswords: LeakedPasswordService,
  password: string,
): Promise<void> {
  if (await leakedPasswords.isLeaked(password)) {
    throw new UserError(UserErrorCodes.PASSWORD_LEAKED);
  }
}

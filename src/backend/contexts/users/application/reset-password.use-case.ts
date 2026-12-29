import { EmailService } from '../../../shared/domain/email.service';
import { UserError, UserErrorCodes } from '../domain/UserError';
import { AuthRepository } from '../domain/auth.repo';
import { LeakedPasswordService, refuseLeakedPassword } from '../domain/leaked-password.service';
import { RecoveryProofs } from '../domain/recovery-proof';

/** The password was already the account's: nothing changed, and the proof moves on with it. */
export type ResetPasswordResult =
  { changed: true } | { changed: false; proof: string; maxAgeSeconds: number };

export interface ResetPasswordInput {
  /** The recovery cookie's value, as the browser sent it. */
  proof: string | undefined;
  newPassword: string;
}

/**
 * Sets the new password after a recovery link. The current password is unknown here, so what
 * stands in for it is the proof the confirm route handed out for that link: bound to this account
 * and this very session, and short-lived. An ordinary signed-in session has none and is refused,
 * so it can only change the password through the form that asks for the current one. The owner
 * gets the same "password changed" e-mail as there.
 */
export class ResetPasswordUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly recoveryProofs: RecoveryProofs,
    private readonly emailService: EmailService,
    private readonly leakedPasswords: LeakedPasswordService,
  ) {}

  async execute(
    input: ResetPasswordInput,
    forgotPasswordLink: string,
    locale: string,
  ): Promise<ResetPasswordResult> {
    if (!input.newPassword) {
      throw new UserError(UserErrorCodes.UPDATE_PASSWORD_REQUIRED);
    }

    const [user, sessionId] = await Promise.all([
      this.authRepository.getSessionUser(),
      this.authRepository.getSessionId(),
    ]);
    // All the refusals answer the same, whatever is missing: no session, no proof, a wrong or an
    // old one, someone else's
    if (!user?.email || !sessionId || !input.proof) {
      throw new UserError(UserErrorCodes.AUTH_LINK_EXPIRED);
    }
    // The account's state when the link was verified: a password change since makes it differ
    const version = await this.authRepository.getAccountVersion(user.id);
    if (!this.recoveryProofs.verify(input.proof, user.id, sessionId, version)) {
      throw new UserError(UserErrorCodes.AUTH_LINK_EXPIRED);
    }

    // Before the comparison below, which signs in and so would use up the proof: after this
    // refusal the same link still opens another attempt
    await refuseLeakedPassword(this.leakedPasswords, input.newPassword);

    // The admin API doesn't refuse the same password, as the session did
    if (await this.authRepository.verifyPassword(user.email, input.newPassword)) {
      // That sign-in touched the account, which would kill the proof: the person's next, valid
      // attempt must still work, within the same 15 minutes
      const renewed = this.recoveryProofs.renew(
        input.proof,
        user.id,
        sessionId,
        version,
        await this.authRepository.getAccountVersion(user.id),
      );
      if (!renewed) throw new UserError(UserErrorCodes.AUTH_LINK_EXPIRED);
      return { changed: false, ...renewed };
    }

    await this.authRepository.updatePassword(user.id, input.newPassword);

    // The password already changed: a failed e-mail must not report the change as failed
    try {
      await this.emailService.sendPasswordChangedEmail(user.email, forgotPasswordLink, locale);
    } catch (error) {
      console.error('Failed to send the password changed e-mail:', (error as Error).name);
    }
    return { changed: true };
  }
}

import {
  AUTH_EMAIL_MIN_DURATION_MS,
  withMinimumDuration,
} from '../../../shared/application/minimum-duration';
import { EmailService } from '../../../shared/domain/email.service';
import { UserError, UserErrorCodes } from '../domain/UserError';
import { AuthEmailThrottleRepo, sendOrRelease } from '../domain/auth-email-throttle.repo';
import { AuthRepository } from '../domain/auth.repo';
import { LeakedPasswordService, refuseLeakedPassword } from '../domain/leaked-password.service';

export class SignUpUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly emailService: EmailService,
    private readonly emailThrottle: AuthEmailThrottleRepo,
    private readonly leakedPasswords: LeakedPasswordService,
  ) {}

  async execute(
    email: string,
    password: string,
    confirmUrl: string,
    locale: string,
  ): Promise<void> {
    if (!email || !password) {
      throw new UserError(UserErrorCodes.SIGNUP_REQUIRED_FIELDS);
    }

    // Before looking the e-mail up: the refusal is the same whether it has an account or not. And
    // outside the minimum duration below: it is as slow for both, and would only use it up
    await refuseLeakedPassword(this.leakedPasswords, password);

    await withMinimumDuration(AUTH_EMAIL_MIN_DURATION_MS, () =>
      this.register(email, password, confirmUrl, locale),
    );
  }

  private async register(
    email: string,
    password: string,
    confirmUrl: string,
    locale: string,
  ): Promise<void> {
    // An e-mail that already has an account gets the same answer as a new one, and its owner gets
    // an e-mail instead, so the form can't be used to find out who is registered (like the
    // password reset).
    if (await this.authRepository.existsByEmail(email)) {
      await this.answerExistingAccount(email, confirmUrl, locale);
      return;
    }

    let confirmationLink: string;
    try {
      // admin.generateLink com type: signup cria o usuário e gera o link de confirmação
      confirmationLink = await this.authRepository.generateSignUpLink(email, password, confirmUrl);
    } catch (error) {
      // Registered between the check and the call: same answer
      if (error instanceof UserError && error.code === UserErrorCodes.SIGNUP_DUPLICATE_EMAIL) {
        await this.answerExistingAccount(email, confirmUrl, locale);
        return;
      }
      throw error;
    }

    // The interval can only be claimed once the account exists (it is keyed by the user). A second
    // sign-up of the same new e-mail at the same moment reaches the existing-account path instead,
    // which claims the same interval: only one of them sends
    if (!(await this.emailThrottle.claim(email, 'signup'))) return;
    await sendOrRelease(this.emailThrottle, email, 'signup', () =>
      this.emailService.sendConfirmationEmail(email, confirmationLink, locale),
    );
  }

  /**
   * At most one e-mail per interval, and none inside it, with the same answer. A confirmed account
   * gets the notice to sign in with its password.
   *
   * One that never confirmed may have been started by someone else, with a password they know.
   * Its owner gets a recovery link instead of a new confirmation: opening it confirms the e-mail
   * and asks for a password, so the one set at sign-up never stays in the owner's account.
   */
  private async answerExistingAccount(email: string, confirmUrl: string, locale: string) {
    if (!(await this.emailThrottle.claim(email, 'signup'))) return;

    await sendOrRelease(this.emailThrottle, email, 'signup', () =>
      this.sendToExistingAccount(email, confirmUrl, locale),
    );
  }

  private async sendToExistingAccount(email: string, confirmUrl: string, locale: string) {
    if (!(await this.authRepository.isEmailConfirmed(email))) {
      try {
        const link = await this.authRepository.generateFinishSignUpLink(email, confirmUrl);
        await this.emailService.sendFinishSignUpEmail(email, link, locale);
        return;
      } catch (error) {
        // Confirmed in the meantime: nothing was changed, and it gets the notice below
        if (!(error instanceof UserError && error.code === UserErrorCodes.SIGNUP_DUPLICATE_EMAIL)) {
          throw error;
        }
      }
    }

    const forgotPasswordLink = `${new URL(confirmUrl).origin}/forgot-password`;
    await this.emailService.sendAccountExistsEmail(email, forgotPasswordLink, locale);
  }
}

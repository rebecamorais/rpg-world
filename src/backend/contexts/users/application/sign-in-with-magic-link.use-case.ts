import { EmailService } from '../../../shared/domain/email.service';
import { UserError, UserErrorCodes } from '../domain/UserError';
import { AuthEmailThrottleRepo, sendOrRelease } from '../domain/auth-email-throttle.repo';
import { AuthRepository } from '../domain/auth.repo';

export class SignInWithMagicLinkUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly emailService: EmailService,
    private readonly emailThrottle: AuthEmailThrottleRepo,
  ) {}

  async execute(email: string, confirmUrl: string, locale: string): Promise<void> {
    if (!email) {
      throw new UserError(UserErrorCodes.SIGNIN_MAGIC_LINK_EMAIL_REQUIRED);
    }

    // Only existing accounts get a link: generating one for an unknown e-mail would create the
    // account. The claim is false for an unknown e-mail and for one that got a link too recently,
    // and the answer is the same in every case, so the form can't be used to find out who is
    // registered nor to flood an inbox. New accounts come from sign-up or Google.
    if (!(await this.emailThrottle.claim(email, 'magiclink'))) return;

    await sendOrRelease(this.emailThrottle, email, 'magiclink', () =>
      this.send(email, confirmUrl, locale),
    );
  }

  private async send(email: string, confirmUrl: string, locale: string): Promise<void> {
    // A magic link would confirm an account someone else may have started with their own
    // password, and leave that password in place. Its owner chooses the password instead
    if (!(await this.authRepository.isEmailConfirmed(email))) {
      try {
        const link = await this.authRepository.generateFinishSignUpLink(email, confirmUrl);
        await this.emailService.sendFinishSignUpEmail(email, link, locale);
        return;
      } catch (error) {
        // Confirmed in the meantime: nothing was changed, and it gets the usual magic link
        if (!(error instanceof UserError && error.code === UserErrorCodes.SIGNUP_DUPLICATE_EMAIL)) {
          throw error;
        }
      }
    }

    const link = await this.authRepository.generateMagicLink(email, confirmUrl);
    await this.emailService.sendMagicLinkEmail(email, link, locale);
  }
}

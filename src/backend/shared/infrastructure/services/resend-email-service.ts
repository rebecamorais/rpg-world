import { Resend } from 'resend';
import 'server-only';

import { EmailService } from '../../domain/email.service';
import { type AuthEmailKind, authEmail } from '../email/auth-email';

export class ResendEmailService implements EmailService {
  private resend: Resend;

  constructor(
    apiKey: string,
    private readonly fromEmail: string,
  ) {
    this.resend = new Resend(apiKey);
  }

  async sendConfirmationEmail(email: string, confirmationLink: string, locale: string) {
    await this.send('confirmation', email, confirmationLink, locale);
  }

  async sendPasswordResetEmail(email: string, resetLink: string, locale: string) {
    await this.send('passwordReset', email, resetLink, locale);
  }

  async sendMagicLinkEmail(email: string, signInLink: string, locale: string) {
    await this.send('magicLink', email, signInLink, locale);
  }

  async sendAccountExistsEmail(email: string, forgotPasswordLink: string, locale: string) {
    await this.send('accountExists', email, forgotPasswordLink, locale);
  }

  async sendAccountDeletionEmail(email: string, confirmLink: string, locale: string) {
    await this.send('accountDeletion', email, confirmLink, locale);
  }

  async sendPasswordChangedEmail(email: string, forgotPasswordLink: string, locale: string) {
    await this.send('passwordChanged', email, forgotPasswordLink, locale);
  }

  async sendFinishSignUpEmail(email: string, finishLink: string, locale: string) {
    await this.send('finishSignUp', email, finishLink, locale);
  }

  private async send(kind: AuthEmailKind, email: string, link: string, locale: string) {
    const { error } = await this.resend.emails.send({
      from: this.fromEmail,
      to: [email],
      ...(await authEmail(kind, link, locale)),
    });

    // Only the error's name: the provider's message can repeat the address
    if (error) {
      throw new Error(`Failed to send ${kind} email: ${error.name}`);
    }
  }
}

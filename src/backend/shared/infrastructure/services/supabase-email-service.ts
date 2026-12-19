import nodemailer, { type Transporter } from 'nodemailer';
import { render } from 'react-email';
import 'server-only';

import { EmailService } from '../../domain/email.service';
import { type AuthEmailKind, authEmail } from '../email/auth-email';

/**
 * Local e-mails, for development and the tests: the same ones production sends, delivered to the
 * local stack's inbox over SMTP, with the link printed in the console.
 */
export class SupabaseEmailService implements EmailService {
  private readonly transporter: Transporter;

  constructor(private readonly fromEmail: string) {
    this.transporter = nodemailer.createTransport({
      host: '127.0.0.1',
      // Inbucket SMTP of the local stack: 54325 for dev, 54425 for the test stack (e2e)
      port: Number(process.env.LOCAL_SMTP_PORT) || 54325,
      secure: false, // The local Inbucket has no TLS
    });
  }

  async sendConfirmationEmail(email: string, confirmationLink: string, locale: string) {
    await this.sendAndLog('confirmation', email, confirmationLink, locale);
  }

  async sendPasswordResetEmail(email: string, resetLink: string, locale: string) {
    await this.sendAndLog('passwordReset', email, resetLink, locale);
  }

  async sendMagicLinkEmail(email: string, signInLink: string, locale: string) {
    await this.sendAndLog('magicLink', email, signInLink, locale);
  }

  async sendAccountExistsEmail(email: string, forgotPasswordLink: string, locale: string) {
    await this.sendAndLog('accountExists', email, forgotPasswordLink, locale);
  }

  /** Unlike the others, prints neither the address nor the link: whoever has the link can delete. */
  async sendAccountDeletionEmail(email: string, confirmLink: string, locale: string) {
    const mail = await this.compose('accountDeletion', email, confirmLink, locale);
    try {
      await this.transporter.sendMail(mail);
    } catch {
      console.warn('Warning: Could not send the account deletion email to local Inbucket.');
    }
  }

  async sendPasswordChangedEmail(email: string, forgotPasswordLink: string, locale: string) {
    await this.sendAndLog('passwordChanged', email, forgotPasswordLink, locale);
  }

  async sendFinishSignUpEmail(email: string, finishLink: string, locale: string) {
    await this.sendAndLog('finishSignUp', email, finishLink, locale);
  }

  private async sendAndLog(kind: AuthEmailKind, email: string, link: string, locale: string) {
    const mail = await this.compose(kind, email, link, locale);

    console.log(`\n--- DEVELOPMENT EMAIL: ${kind} (${locale}) ---`);
    console.log(`To: ${email}`);
    console.log(`Link: ${link}`);

    try {
      await this.transporter.sendMail(mail);
      console.log('Status: Email sent to local Inbucket.');
    } catch (error) {
      console.warn('Warning: Could not connect to the local Inbucket SMTP server.');
      console.warn('Make sure Inbucket is running if you want to test the email UI.');
      console.warn(`Error: ${(error as Error).message}`);
    }
    console.log('-------------------------------------\n');
  }

  private async compose(kind: AuthEmailKind, email: string, link: string, locale: string) {
    const { subject, react } = await authEmail(kind, link, locale);
    return { from: this.fromEmail, to: email, subject, html: await render(react) };
  }
}

/** The e-mails the app sends, each written in `locale`: the language the person is using. */
export interface EmailService {
  sendConfirmationEmail(email: string, confirmationLink: string, locale: string): Promise<void>;
  sendPasswordResetEmail(email: string, resetLink: string, locale: string): Promise<void>;
  sendMagicLinkEmail(email: string, signInLink: string, locale: string): Promise<void>;
  /** Tells the owner of an already registered e-mail that someone tried to sign up with it. */
  sendAccountExistsEmail(email: string, forgotPasswordLink: string, locale: string): Promise<void>;
  sendAccountDeletionEmail(email: string, confirmLink: string, locale: string): Promise<void>;
  /** Tells the owner the password changed, with a way to pick a new one if it wasn't them. */
  sendPasswordChangedEmail(
    email: string,
    forgotPasswordLink: string,
    locale: string,
  ): Promise<void>;
  /**
   * For an account started but never confirmed: confirms the e-mail and has the owner choose the
   * password, so one set by whoever started the sign-up never stays.
   */
  sendFinishSignUpEmail(email: string, finishLink: string, locale: string): Promise<void>;
}

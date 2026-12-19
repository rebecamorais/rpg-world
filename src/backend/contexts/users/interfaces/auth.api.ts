import { RequestAccountDeletionInput } from '../application/request-account-deletion.use-case';
import { ResetPasswordInput } from '../application/reset-password.use-case';
import { UpdatePasswordInput } from '../application/update-password.use-case';
import { EmailLinkType } from '../domain/auth.repo';
import { AuthContext } from '../index';

export const makeAuthApi = (authContext: AuthContext) => ({
  getSessionUser: async () => {
    return authContext.getSession.execute();
  },

  signInWithMagicLink: async (email: string, confirmUrl: string, locale: string) => {
    await authContext.signInWithMagicLink.execute(email, confirmUrl, locale);
    return { success: true };
  },

  signInWithPassword: async (email: string, password: string, clientIp?: string) => {
    await authContext.signInWithPassword.execute(email, password, clientIp);
    return { success: true };
  },

  signUp: async (email: string, password: string, redirectTo: string, locale: string) => {
    await authContext.signUp.execute(email, password, redirectTo, locale);
    return { success: true };
  },

  requestPasswordReset: async (email: string, redirectTo: string, locale: string) => {
    await authContext.requestPasswordReset.execute(email, redirectTo, locale);
    return { success: true };
  },

  updatePassword: async (
    input: UpdatePasswordInput,
    forgotPasswordLink: string,
    locale: string,
  ) => {
    await authContext.updatePassword.execute(input, forgotPasswordLink, locale);
    return { success: true };
  },

  completeRecovery: async (
    input: ResetPasswordInput,
    forgotPasswordLink: string,
    locale: string,
  ) => {
    return authContext.completeRecovery.execute(input, forgotPasswordLink, locale);
  },

  hasRecoveryProof: async (proof: string | undefined) => {
    return authContext.hasRecoveryProof.execute(proof);
  },

  callbackExchange: async (code: string) => {
    await authContext.callbackExchange.execute(code);
    return { success: true };
  },

  verifyEmailLink: async (tokenHash: string, type: EmailLinkType) => {
    return authContext.verifyEmailLink.execute(tokenHash, type);
  },

  signOut: async () => {
    await authContext.signOut.execute();
    return { success: true };
  },

  requestAccountDeletion: async (
    input: RequestAccountDeletionInput,
    confirmUrl: string,
    locale: string,
  ) => {
    await authContext.requestAccountDeletion.execute(input, confirmUrl, locale);
  },

  getAccountDeletion: async (token: string) => {
    return authContext.getAccountDeletion.execute(token);
  },

  deleteAccount: async (token: string) => {
    await authContext.deleteAccount.execute(token);
  },

  hasPassword: async (userId: string) => {
    return authContext.hasPassword.execute(userId);
  },
});

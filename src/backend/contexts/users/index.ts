import { SupabaseClient } from '@supabase/supabase-js';

import { EmailService } from '../../shared/domain/email.service';
import { ownAssetPath } from '../../shared/infrastructure/helpers/format-asset-url';
import { SupabaseStorageRepository } from '../../shared/infrastructure/repositories/supabase-storage-repository';
import { CallbackExchangeUseCase } from './application/callback-exchange.use-case';
import { DeleteAccountUseCase } from './application/delete-account.use-case';
import { GetAccountDeletionUseCase } from './application/get-account-deletion.use-case';
import { GetProfileUseCase } from './application/get-profile.use-case';
import { GetSessionUserUseCase } from './application/get-session-user.use-case';
import { HasPasswordUseCase } from './application/has-password.use-case';
import { HasRecoveryProofUseCase } from './application/has-recovery-proof.use-case';
import { RequestAccountDeletionUseCase } from './application/request-account-deletion.use-case';
import { RequestPasswordResetUseCase } from './application/request-password-reset.use-case';
import { ResetPasswordUseCase } from './application/reset-password.use-case';
import { SignInWithMagicLinkUseCase } from './application/sign-in-with-magic-link.use-case';
import { SignInWithPasswordUseCase } from './application/sign-in-with-password.use-case';
import { SignOutUseCase } from './application/sign-out.use-case';
import { SignUpUseCase } from './application/sign-up.use-case';
import { UpdatePasswordUseCase } from './application/update-password.use-case';
import { UpdateProfileUseCase } from './application/update-profile.use-case';
import { UploadAvatarUseCase } from './application/upload-avatar.use-case';
import { VerifyEmailLinkUseCase } from './application/verify-email-link.use-case';
import { RecoveryProofs } from './domain/recovery-proof';
import { SupabaseAccountDeletionRepository } from './infrastructure/repositories/supabase-account-deletion.repository';
import { SupabaseAuthEmailThrottleRepository } from './infrastructure/repositories/supabase-auth-email-throttle.repository';
import { SupabaseAuthLoginThrottleRepository } from './infrastructure/repositories/supabase-auth-login-throttle.repository';
import { SupabaseAuthRepository } from './infrastructure/repositories/supabase-auth-repository';
import { SupabaseProfileRepository } from './infrastructure/repositories/supabase-profile-repository';
import { PwnedPasswordsService } from './infrastructure/services/pwned-passwords.service';

export interface AuthContextConfig {
  userClient: SupabaseClient;
  // Service role, required by auth admin APIs (generateLink, listUsers)
  adminClient: SupabaseClient;
  emailService: EmailService;
  /** A server secret the deployment already has (the service role key): the proofs' key comes from it. */
  recoverySecret: string | undefined;
}

export interface UserProfileContextConfig {
  userClient: SupabaseClient;
}

export interface AuthContext {
  getSession: GetSessionUserUseCase;
  signInWithMagicLink: SignInWithMagicLinkUseCase;
  signInWithPassword: SignInWithPasswordUseCase;
  signUp: SignUpUseCase;
  requestPasswordReset: RequestPasswordResetUseCase;
  updatePassword: UpdatePasswordUseCase;
  callbackExchange: CallbackExchangeUseCase;
  verifyEmailLink: VerifyEmailLinkUseCase;
  completeRecovery: ResetPasswordUseCase;
  hasRecoveryProof: HasRecoveryProofUseCase;
  signOut: SignOutUseCase;
  requestAccountDeletion: RequestAccountDeletionUseCase;
  getAccountDeletion: GetAccountDeletionUseCase;
  deleteAccount: DeleteAccountUseCase;
  hasPassword: HasPasswordUseCase;
}

export interface UserProfileContext {
  getProfile: GetProfileUseCase;
  updateProfile: UpdateProfileUseCase;
  uploadAvatar: UploadAvatarUseCase;
}

export const createAuthContext = (config: AuthContextConfig): AuthContext => {
  const authRepository = new SupabaseAuthRepository(config.userClient, config.adminClient);
  const profileRepository = new SupabaseProfileRepository(config.userClient);
  const accountDeletionRepo = new SupabaseAccountDeletionRepository(config.adminClient);
  const recoveryProofs = new RecoveryProofs(config.recoverySecret);
  const emailThrottle = new SupabaseAuthEmailThrottleRepository(config.adminClient);
  const leakedPasswords = new PwnedPasswordsService();

  return {
    getSession: new GetSessionUserUseCase(authRepository),
    signInWithMagicLink: new SignInWithMagicLinkUseCase(
      authRepository,
      config.emailService,
      emailThrottle,
    ),
    signInWithPassword: new SignInWithPasswordUseCase(
      authRepository,
      new SupabaseAuthLoginThrottleRepository(config.adminClient),
    ),
    signUp: new SignUpUseCase(authRepository, config.emailService, emailThrottle, leakedPasswords),
    requestPasswordReset: new RequestPasswordResetUseCase(
      authRepository,
      config.emailService,
      emailThrottle,
    ),
    updatePassword: new UpdatePasswordUseCase(
      authRepository,
      accountDeletionRepo,
      config.emailService,
      leakedPasswords,
    ),
    callbackExchange: new CallbackExchangeUseCase(authRepository, profileRepository),
    verifyEmailLink: new VerifyEmailLinkUseCase(authRepository, recoveryProofs),
    completeRecovery: new ResetPasswordUseCase(
      authRepository,
      recoveryProofs,
      config.emailService,
      leakedPasswords,
    ),
    hasRecoveryProof: new HasRecoveryProofUseCase(authRepository, recoveryProofs),
    signOut: new SignOutUseCase(authRepository),
    requestAccountDeletion: new RequestAccountDeletionUseCase(
      accountDeletionRepo,
      authRepository,
      config.emailService,
    ),
    getAccountDeletion: new GetAccountDeletionUseCase(accountDeletionRepo),
    deleteAccount: new DeleteAccountUseCase(accountDeletionRepo, authRepository),
    hasPassword: new HasPasswordUseCase(authRepository),
  };
};

export const createUserProfileContext = (config: UserProfileContextConfig): UserProfileContext => {
  const profileRepository = new SupabaseProfileRepository(config.userClient);
  const storageRepository = new SupabaseStorageRepository(config.userClient);

  return {
    getProfile: new GetProfileUseCase(profileRepository),
    updateProfile: new UpdateProfileUseCase(profileRepository, storageRepository, ownAssetPath),
    uploadAvatar: new UploadAvatarUseCase(storageRepository),
  };
};

import { UserError, UserErrorCodes } from '../domain/UserError';
import { AuthRepository, EmailLinkType } from '../domain/auth.repo';
import { RecoveryProofs } from '../domain/recovery-proof';

export interface VerifiedEmailLink {
  /** Only for a recovery link: what the new-password step asks for. Nothing else gets one. */
  recoveryProof?: string;
}

export class VerifyEmailLinkUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly recoveryProofs: RecoveryProofs,
  ) {}

  async execute(tokenHash: string, type: EmailLinkType): Promise<VerifiedEmailLink> {
    if (!tokenHash) {
      throw new UserError(UserErrorCodes.AUTH_CODE_REQUIRED);
    }

    const { userId, sessionId } = await this.authRepository.verifyEmailLink(tokenHash, type);

    // The link's type came out of the token the server just verified, never from a client flag
    return type === 'recovery'
      ? {
          recoveryProof: this.recoveryProofs.issue(
            userId,
            sessionId,
            await this.authRepository.getAccountVersion(userId),
          ),
        }
      : {};
  }
}

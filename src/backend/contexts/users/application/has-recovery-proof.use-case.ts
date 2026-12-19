import { AuthRepository } from '../domain/auth.repo';
import { RecoveryProofs } from '../domain/recovery-proof';

/** Whether the current session came from a recovery link, which is what opens "new password". */
export class HasRecoveryProofUseCase {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly recoveryProofs: RecoveryProofs,
  ) {}

  async execute(proof: string | undefined): Promise<boolean> {
    const [user, sessionId] = await Promise.all([
      this.authRepository.getSessionUser(),
      this.authRepository.getSessionId(),
    ]);
    if (!user || !sessionId || !proof) return false;
    const version = await this.authRepository.getAccountVersion(user.id);
    return this.recoveryProofs.verify(proof, user.id, sessionId, version);
  }
}

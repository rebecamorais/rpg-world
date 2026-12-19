import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthRepository } from '../domain/auth.repo';
import { RecoveryProofs } from '../domain/recovery-proof';
import { HasRecoveryProofUseCase } from './has-recovery-proof.use-case';

const proofs = new RecoveryProofs('a-server-secret-of-some-length-1234');
const getSessionUser = vi.fn();
const getSessionId = vi.fn();
const getAccountVersion = vi.fn();
const useCase = new HasRecoveryProofUseCase(
  { getSessionUser, getSessionId, getAccountVersion } as unknown as AuthRepository,
  proofs,
);

describe('HasRecoveryProofUseCase', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getSessionUser.mockResolvedValue({ id: 'user-1' });
    getSessionId.mockResolvedValue('session-1');
    getAccountVersion.mockResolvedValue('v1');
  });

  it('vale para a prova da conta, da sessão e do estado atual', async () => {
    expect(await useCase.execute(proofs.issue('user-1', 'session-1', 'v1'))).toBe(true);
  });

  it('não vale sem prova, sem sessão, nem para outra sessão ou conta mudada', async () => {
    expect(await useCase.execute(undefined)).toBe(false);
    expect(await useCase.execute(proofs.issue('user-1', 'session-2', 'v1'))).toBe(false);
    expect(await useCase.execute(proofs.issue('user-1', 'session-1', 'v0'))).toBe(false);
    getSessionUser.mockResolvedValue(null);
    expect(await useCase.execute(proofs.issue('user-1', 'session-1', 'v1'))).toBe(false);
  });
});

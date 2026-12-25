import { describe, expect, it, vi } from 'vitest';

import { UserErrorCodes } from '../domain/UserError';
import { AuthRepository } from '../domain/auth.repo';
import { RecoveryProofs } from '../domain/recovery-proof';
import { VerifyEmailLinkUseCase } from './verify-email-link.use-case';

const proofs = new RecoveryProofs('a-server-secret-of-some-length-1234');
const verifyEmailLink = vi.fn().mockResolvedValue({ userId: 'user-1', sessionId: 'session-1' });
const getAccountVersion = vi.fn().mockResolvedValue('v1');
const useCase = new VerifyEmailLinkUseCase(
  { verifyEmailLink, getAccountVersion } as unknown as AuthRepository,
  proofs,
);

describe('VerifyEmailLinkUseCase', () => {
  it('o link de recuperação deixa a prova da conta e da sessão que abriu', async () => {
    const { recoveryProof } = await useCase.execute('hash', 'recovery');

    expect(proofs.verify(recoveryProof, 'user-1', 'session-1', 'v1')).toBe(true);
  });

  it('sem o token do link, recusa antes de perguntar ao Auth', async () => {
    verifyEmailLink.mockClear();

    await expect(useCase.execute('', 'recovery')).rejects.toMatchObject({
      code: UserErrorCodes.AUTH_CODE_REQUIRED,
    });
    expect(verifyEmailLink).not.toHaveBeenCalled();
  });

  it.each(['signup', 'magiclink'] as const)('o link %s não deixa prova nenhuma', async (type) => {
    expect(await useCase.execute('hash', type)).toEqual({});
  });
});

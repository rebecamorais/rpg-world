import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EmailService } from '../../../shared/domain/email.service';
import { UserErrorCodes } from '../domain/UserError';
import { AuthRepository } from '../domain/auth.repo';
import { RecoveryProofs } from '../domain/recovery-proof';
import { ResetPasswordUseCase } from './reset-password.use-case';

const FORGOT = 'https://rpg.test/forgot-password';
const proofs = new RecoveryProofs('a-server-secret-of-some-length-1234');

describe('ResetPasswordUseCase', () => {
  const getSessionUser = vi.fn();
  const getSessionId = vi.fn();
  const verifyPassword = vi.fn();
  const getAccountVersion = vi.fn();
  const updatePassword = vi.fn();
  const sendPasswordChangedEmail = vi.fn();
  const isLeaked = vi.fn();

  const useCase = new ResetPasswordUseCase(
    {
      getSessionUser,
      getSessionId,
      getAccountVersion,
      verifyPassword,
      updatePassword,
    } as unknown as AuthRepository,
    proofs,
    { sendPasswordChangedEmail } as unknown as EmailService,
    { isLeaked },
  );

  beforeEach(() => {
    vi.resetAllMocks();
    getSessionUser.mockResolvedValue({ id: 'user-1', email: 'hero@example.com' });
    getSessionId.mockResolvedValue('session-1');
    getAccountVersion.mockResolvedValue('v1');
    verifyPassword.mockResolvedValue(false);
    isLeaked.mockResolvedValue(false);
  });

  it('com a prova do link, troca a senha e avisa por e-mail', async () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');

    await useCase.execute({ proof, newPassword: 'new-secret' }, FORGOT, 'pt');

    expect(updatePassword).toHaveBeenCalledWith('user-1', 'new-secret');
    expect(sendPasswordChangedEmail).toHaveBeenCalledWith('hero@example.com', FORGOT, 'pt');
  });

  it('uma sessão comum, sem prova, é recusada e nada muda', async () => {
    await expect(
      useCase.execute({ proof: undefined, newPassword: 'x-secret' }, FORGOT, 'pt'),
    ).rejects.toMatchObject({ code: UserErrorCodes.AUTH_LINK_EXPIRED });

    expect(updatePassword).not.toHaveBeenCalled();
    expect(sendPasswordChangedEmail).not.toHaveBeenCalled();
  });

  it.each([
    ['de outra conta', () => proofs.issue('user-2', 'session-1', 'v1')],
    ['de outra sessão', () => proofs.issue('user-1', 'session-2', 'v1')],
    ['adulterada', () => `${proofs.issue('user-1', 'session-1', 'v1')}x`],
  ])('recusa a prova %s', async (_name, make) => {
    await expect(
      useCase.execute({ proof: make(), newPassword: 'x-secret' }, FORGOT, 'pt'),
    ).rejects.toMatchObject({ code: UserErrorCodes.AUTH_LINK_EXPIRED });

    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('recusa a mesma prova depois que a senha mudou (a conta mudou de estado)', async () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');
    getAccountVersion.mockResolvedValue('v2');

    await expect(
      useCase.execute({ proof, newPassword: 'x-secret' }, FORGOT, 'pt'),
    ).rejects.toMatchObject({
      code: UserErrorCodes.AUTH_LINK_EXPIRED,
    });
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('recusa sem sessão, mesmo com uma prova válida de antes', async () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');
    getSessionUser.mockResolvedValue(null);

    await expect(
      useCase.execute({ proof, newPassword: 'x-secret' }, FORGOT, 'pt'),
    ).rejects.toMatchObject({
      code: UserErrorCodes.AUTH_LINK_EXPIRED,
    });
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('recusa a mesma senha que a conta já tem', async () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');
    verifyPassword.mockResolvedValue(true);

    // The sign-in of the check touches the account: its state moves on
    getAccountVersion.mockResolvedValueOnce('v1').mockResolvedValueOnce('v2');

    const result = await useCase.execute({ proof, newPassword: 'same-secret' }, FORGOT, 'pt');

    expect(result).toMatchObject({ changed: false });
    expect(updatePassword).not.toHaveBeenCalled();
    expect(sendPasswordChangedEmail).not.toHaveBeenCalled();
    // The renewed proof opens the next attempt, which is not the same password
    const renewed = (result as { proof: string }).proof;
    getAccountVersion.mockResolvedValue('v2');
    verifyPassword.mockResolvedValue(false);
    await expect(
      useCase.execute({ proof: renewed, newPassword: 'other-secret' }, FORGOT, 'pt'),
    ).resolves.toEqual({ changed: true });
    expect(updatePassword).toHaveBeenCalledWith('user-1', 'other-secret');
  });

  it('repassa a senha fraca que o Auth recusa, sem avisar por e-mail', async () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');
    updatePassword.mockRejectedValue(new Error('weak'));

    await expect(useCase.execute({ proof, newPassword: 'weakweak' }, FORGOT, 'pt')).rejects.toThrow(
      'weak',
    );
    expect(sendPasswordChangedEmail).not.toHaveBeenCalled();
  });

  it('senha vazada: recusa, e a mesma prova ainda serve para tentar outra', async () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');
    isLeaked.mockResolvedValueOnce(true);

    await expect(
      useCase.execute({ proof, newPassword: 'leaked-secret' }, FORGOT, 'pt'),
    ).rejects.toMatchObject({ code: UserErrorCodes.PASSWORD_LEAKED });
    // That sign-in would touch the account and kill the proof
    expect(verifyPassword).not.toHaveBeenCalled();
    expect(updatePassword).not.toHaveBeenCalled();
    expect(sendPasswordChangedEmail).not.toHaveBeenCalled();

    await expect(
      useCase.execute({ proof, newPassword: 'other-secret' }, FORGOT, 'pt'),
    ).resolves.toEqual({ changed: true });
  });

  it('sem a prova, nem consulta os vazamentos', async () => {
    await expect(
      useCase.execute({ proof: undefined, newPassword: 'x-secret' }, FORGOT, 'pt'),
    ).rejects.toMatchObject({ code: UserErrorCodes.AUTH_LINK_EXPIRED });
    expect(isLeaked).not.toHaveBeenCalled();
  });

  it('sem senha nova, recusa antes de olhar a sessão', async () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');

    await expect(useCase.execute({ proof, newPassword: '' }, FORGOT, 'pt')).rejects.toMatchObject({
      code: UserErrorCodes.UPDATE_PASSWORD_REQUIRED,
    });
    expect(getSessionUser).not.toHaveBeenCalled();
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('a mesma senha com uma prova que não se renova: o link venceu, sem prova nova', async () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');
    verifyPassword.mockResolvedValue(true);
    // The proof ran out between the check and the renewal, while the password was being compared
    vi.spyOn(proofs, 'renew').mockReturnValueOnce(null);

    await expect(
      useCase.execute({ proof, newPassword: 'same-secret' }, FORGOT, 'pt'),
    ).rejects.toMatchObject({ code: UserErrorCodes.AUTH_LINK_EXPIRED });
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('a senha já trocada não vira erro se o e-mail falhar; o registro leva só o nome do erro', async () => {
    const proof = proofs.issue('user-1', 'session-1', 'v1');
    sendPasswordChangedEmail.mockRejectedValue(new Error('smtp down for hero@example.com'));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      useCase.execute({ proof, newPassword: 'new-secret' }, FORGOT, 'pt'),
    ).resolves.toEqual({
      changed: true,
    });
    // The provider's message may carry the address: only the error's name is logged
    expect(logged.mock.calls).toEqual([['Failed to send the password changed e-mail:', 'Error']]);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EmailService } from '../../../shared/domain/email.service';
import { UserErrorCodes } from '../domain/UserError';
import { AccountDeletionRepo } from '../domain/account-deletion.repo';
import { AuthRepository } from '../domain/auth.repo';
import { UpdatePasswordUseCase } from './update-password.use-case';

const FORGOT = 'https://rpg.test/forgot-password';
const INPUT = {
  userId: 'user-1',
  email: 'hero@example.com',
  currentPassword: 'old-secret',
  newPassword: 'new-secret',
};

describe('UpdatePasswordUseCase', () => {
  const updatePassword = vi.fn();
  const hasPassword = vi.fn();
  const verifyPassword = vi.fn();
  const claimPasswordAttempt = vi.fn();
  const releasePasswordAttempt = vi.fn();
  const clearPasswordAttempts = vi.fn();
  const sendPasswordChangedEmail = vi.fn();
  const isLeaked = vi.fn();

  const useCase = new UpdatePasswordUseCase(
    { updatePassword, hasPassword, verifyPassword } as unknown as AuthRepository,
    {
      claimPasswordAttempt,
      releasePasswordAttempt,
      clearPasswordAttempts,
    } as unknown as AccountDeletionRepo,
    { sendPasswordChangedEmail } as unknown as EmailService,
    { isLeaked },
  );

  beforeEach(() => {
    vi.resetAllMocks();
    hasPassword.mockResolvedValue(true);
    verifyPassword.mockResolvedValue(true);
    claimPasswordAttempt.mockResolvedValue(true);
    clearPasswordAttempts.mockResolvedValue(undefined);
    isLeaked.mockResolvedValue(false);
  });

  it('confere a senha atual, troca e avisa por e-mail', async () => {
    await useCase.execute(INPUT, FORGOT, 'pt');

    expect(verifyPassword).toHaveBeenCalledWith('hero@example.com', 'old-secret');
    expect(updatePassword).toHaveBeenCalledWith('user-1', 'new-secret');
    expect(sendPasswordChangedEmail).toHaveBeenCalledWith('hero@example.com', FORGOT, 'pt');
  });

  it('a nova igual à atual é recusada (a API de administrador não recusa sozinha)', async () => {
    await expect(
      useCase.execute({ ...INPUT, newPassword: INPUT.currentPassword }, FORGOT, 'pt'),
    ).rejects.toThrow(UserErrorCodes.UPDATE_PASSWORD_SAME);

    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('senha nova vazada: não troca nem manda e-mail', async () => {
    isLeaked.mockResolvedValue(true);

    await expect(useCase.execute(INPUT, FORGOT, 'pt')).rejects.toMatchObject({
      code: UserErrorCodes.PASSWORD_LEAKED,
    });
    expect(isLeaked).toHaveBeenCalledWith('new-secret');
    expect(updatePassword).not.toHaveBeenCalled();
    expect(sendPasswordChangedEmail).not.toHaveBeenCalled();
  });

  it('senha atual errada: não troca nem manda e-mail', async () => {
    verifyPassword.mockResolvedValue(false);

    await expect(useCase.execute(INPUT, FORGOT, 'pt')).rejects.toMatchObject({
      code: UserErrorCodes.UPDATE_PASSWORD_CURRENT_INVALID,
    });
    expect(updatePassword).not.toHaveBeenCalled();
    expect(sendPasswordChangedEmail).not.toHaveBeenCalled();
  });

  it('sem a senha atual, a conta que tem senha é recusada', async () => {
    await expect(
      useCase.execute({ ...INPUT, currentPassword: undefined }, FORGOT, 'pt'),
    ).rejects.toMatchObject({ code: UserErrorCodes.UPDATE_PASSWORD_CURRENT_INVALID });
    expect(verifyPassword).not.toHaveBeenCalled();
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('tentativas esgotadas: recusa sem perguntar ao Auth', async () => {
    claimPasswordAttempt.mockResolvedValue(false);

    await expect(useCase.execute(INPUT, FORGOT, 'pt')).rejects.toMatchObject({
      code: UserErrorCodes.DELETION_TOO_MANY_ATTEMPTS,
    });
    expect(verifyPassword).not.toHaveBeenCalled();
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('conta sem senha (só Google) não cria senha só com a sessão: vai pelo e-mail', async () => {
    hasPassword.mockResolvedValue(false);

    await expect(
      useCase.execute({ ...INPUT, currentPassword: undefined }, FORGOT, 'pt'),
    ).rejects.toThrow(UserErrorCodes.UPDATE_PASSWORD_NO_PASSWORD);

    expect(updatePassword).not.toHaveBeenCalled();
    expect(sendPasswordChangedEmail).not.toHaveBeenCalled();
  });

  it('o e-mail que falha não faz a troca, já feita, parecer falha; o registro leva só o nome do erro', async () => {
    sendPasswordChangedEmail.mockRejectedValue(new Error('smtp down for hero@example.com'));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(useCase.execute(INPUT, FORGOT, 'pt')).resolves.toBeUndefined();
    expect(updatePassword).toHaveBeenCalled();
    // The provider's message may carry the address: only the error's name is logged
    expect(logged.mock.calls).toEqual([['Failed to send the password changed e-mail:', 'Error']]);
  });

  it('a contagem de tentativas que não zera não desfaz a troca, e o e-mail sai', async () => {
    clearPasswordAttempts.mockRejectedValue(new Error('db down'));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(useCase.execute(INPUT, FORGOT, 'pt')).resolves.toBeUndefined();
    expect(clearPasswordAttempts).toHaveBeenCalledWith('user-1');
    expect(sendPasswordChangedEmail).toHaveBeenCalledWith('hero@example.com', FORGOT, 'pt');
    expect(logged.mock.calls).toEqual([['Failed to clear password attempts:', 'db down']]);
  });

  it('deve lançar erro se a nova senha não for fornecida', async () => {
    await expect(useCase.execute({ ...INPUT, newPassword: '' }, FORGOT, 'pt')).rejects.toThrow(
      'auth_error_update_password_required',
    );
    expect(updatePassword).not.toHaveBeenCalled();
  });
});

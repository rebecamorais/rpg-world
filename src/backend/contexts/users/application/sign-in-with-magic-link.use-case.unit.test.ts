import { describe, expect, it, vi } from 'vitest';

import { EmailService } from '../../../shared/domain/email.service';
import { UserError, UserErrorCodes } from '../domain/UserError';
import { AuthEmailThrottleRepo } from '../domain/auth-email-throttle.repo';
import { AuthRepository } from '../domain/auth.repo';
import { SignInWithMagicLinkUseCase } from './sign-in-with-magic-link.use-case';

const CONFIRM_URL = 'https://app.test/api/auth/confirm';

/** `claimed` is false both for an unknown e-mail and inside the interval. */
function setup(claimed: boolean, confirmed = true) {
  const repository = {
    generateMagicLink: vi.fn().mockResolvedValue('https://app.test/api/auth/confirm?token_hash=t'),
    generateFinishSignUpLink: vi
      .fn()
      .mockResolvedValue('https://app.test/api/auth/confirm?token_hash=r'),
    isEmailConfirmed: vi.fn().mockResolvedValue(confirmed),
  };
  const emailService = {
    sendMagicLinkEmail: vi.fn().mockResolvedValue(undefined),
    sendFinishSignUpEmail: vi.fn().mockResolvedValue(undefined),
  };
  const throttle = {
    claim: vi.fn().mockResolvedValue(claimed),
    release: vi.fn().mockResolvedValue(undefined),
  };
  const useCase = new SignInWithMagicLinkUseCase(
    repository as unknown as AuthRepository,
    emailService as unknown as EmailService,
    throttle as AuthEmailThrottleRepo,
  );
  return { repository, emailService, throttle, useCase };
}

describe('SignInWithMagicLinkUseCase', () => {
  it('manda o link de acesso para uma conta existente', async () => {
    const { repository, emailService, useCase } = setup(true);

    await useCase.execute('hero@example.com', CONFIRM_URL, 'pt');

    expect(repository.generateMagicLink).toHaveBeenCalledWith('hero@example.com', CONFIRM_URL);
    expect(emailService.sendMagicLinkEmail).toHaveBeenCalledWith(
      'hero@example.com',
      'https://app.test/api/auth/confirm?token_hash=t',
      'pt',
    );
  });

  // A magic link would confirm it with the password whoever started it chose still in place
  it('conta que não confirmou recebe o link para confirmar e escolher a senha, não o de acesso', async () => {
    const { repository, emailService, useCase } = setup(true, false);

    await useCase.execute('pending@example.com', CONFIRM_URL, 'pt');

    expect(repository.generateMagicLink).not.toHaveBeenCalled();
    expect(repository.generateFinishSignUpLink).toHaveBeenCalledWith(
      'pending@example.com',
      CONFIRM_URL,
    );
    expect(emailService.sendFinishSignUpEmail).toHaveBeenCalledWith(
      'pending@example.com',
      'https://app.test/api/auth/confirm?token_hash=r',
      'pt',
    );
    expect(emailService.sendMagicLinkEmail).not.toHaveBeenCalled();
  });

  it('conta confirmada entre a checagem e a troca da senha recebe o link de acesso de sempre', async () => {
    const { repository, emailService, useCase } = setup(true, false);
    repository.generateFinishSignUpLink.mockRejectedValue(
      new UserError(UserErrorCodes.SIGNUP_DUPLICATE_EMAIL),
    );

    await useCase.execute('pending@example.com', CONFIRM_URL, 'pt');

    expect(emailService.sendFinishSignUpEmail).not.toHaveBeenCalled();
    expect(emailService.sendMagicLinkEmail).toHaveBeenCalled();
  });

  it.each([
    ['outro erro de usuário', new UserError(UserErrorCodes.AUTH_PROVIDER_ERROR)],
    ['uma falha de rede', new Error('connect ECONNREFUSED')],
    // Only a UserError says "already registered": a look-alike from elsewhere is a failure
    [
      'um erro de fora com o mesmo código',
      Object.assign(new Error('x'), { code: UserErrorCodes.SIGNUP_DUPLICATE_EMAIL }),
    ],
  ])(
    'conta que não confirmou: %s ao gerar o link sobe, e nenhum link de acesso sai',
    async (_, error) => {
      const { repository, emailService, useCase } = setup(true, false);
      repository.generateFinishSignUpLink.mockRejectedValue(error);

      await expect(useCase.execute('pending@example.com', CONFIRM_URL, 'pt')).rejects.toBe(error);

      expect(repository.generateMagicLink).not.toHaveBeenCalled();
      expect(emailService.sendMagicLinkEmail).not.toHaveBeenCalled();
    },
  );

  it('responde igual para e-mail desconhecido ou dentro do intervalo, sem gerar link nem mandar e-mail', async () => {
    const { repository, emailService, throttle, useCase } = setup(false);

    await expect(useCase.execute('ghost@example.com', CONFIRM_URL, 'pt')).resolves.toBeUndefined();

    expect(throttle.claim).toHaveBeenCalledWith('ghost@example.com', 'magiclink');
    expect(repository.generateMagicLink).not.toHaveBeenCalled();
    expect(emailService.sendMagicLinkEmail).not.toHaveBeenCalled();
  });

  it('deve lançar erro se o email não for fornecido', async () => {
    const { throttle, useCase } = setup(true);

    await expect(useCase.execute('', CONFIRM_URL, 'pt')).rejects.toThrow(
      'auth_error_signin_magic_link_email_required',
    );
    expect(throttle.claim).not.toHaveBeenCalled();
  });

  it('gerar o link falha: devolve a vaga do intervalo e o erro segue', async () => {
    const { repository, emailService, throttle, useCase } = setup(true);
    repository.generateMagicLink.mockRejectedValue(new Error('auth down'));

    await expect(useCase.execute('hero@example.com', CONFIRM_URL, 'pt')).rejects.toThrow(
      'auth down',
    );
    expect(throttle.release).toHaveBeenCalledWith('hero@example.com', 'magiclink');
    expect(emailService.sendMagicLinkEmail).not.toHaveBeenCalled();
  });

  it('o envio falha, para conta confirmada ou não: devolve a vaga do intervalo', async () => {
    const confirmed = setup(true);
    confirmed.emailService.sendMagicLinkEmail.mockRejectedValue(new Error('smtp down'));
    await expect(confirmed.useCase.execute('hero@example.com', CONFIRM_URL, 'pt')).rejects.toThrow(
      'smtp down',
    );
    expect(confirmed.throttle.release).toHaveBeenCalledWith('hero@example.com', 'magiclink');

    const pending = setup(true, false);
    pending.emailService.sendFinishSignUpEmail.mockRejectedValue(new Error('smtp down'));
    await expect(pending.useCase.execute('hero@example.com', CONFIRM_URL, 'pt')).rejects.toThrow(
      'smtp down',
    );
    expect(pending.throttle.release).toHaveBeenCalledWith('hero@example.com', 'magiclink');
  });

  it('o e-mail saiu, ou não houve reserva: nada é devolvido', async () => {
    const sent = setup(true);
    await sent.useCase.execute('hero@example.com', CONFIRM_URL, 'pt');
    expect(sent.throttle.release).not.toHaveBeenCalled();

    const refused = setup(false);
    await refused.useCase.execute('hero@example.com', CONFIRM_URL, 'pt');
    expect(refused.throttle.release).not.toHaveBeenCalled();
  });
});

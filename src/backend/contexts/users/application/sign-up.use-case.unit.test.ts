import { afterEach, describe, expect, it, vi } from 'vitest';

import { withMinimumDuration } from '../../../shared/application/minimum-duration';
import { EmailService } from '../../../shared/domain/email.service';
import { UserError, UserErrorCodes } from '../domain/UserError';
import { AuthEmailThrottleRepo } from '../domain/auth-email-throttle.repo';
import { AuthRepository } from '../domain/auth.repo';
import { SignUpUseCase } from './sign-up.use-case';

// No wait in the tests, except in the one about the wait
vi.mock('../../../shared/application/minimum-duration', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  withMinimumDuration: vi.fn((_ms: number, work: () => Promise<unknown>) => work()),
}));

const REDIRECT = 'https://app.test/auth/confirm';

function setup({
  exists = false,
  confirmed = true,
  claimed = true,
  leaked = false,
  isLeaked = async () => leaked,
  signUpLink = vi.fn().mockResolvedValue('http://mock-link'),
}: {
  exists?: boolean;
  confirmed?: boolean;
  claimed?: boolean;
  leaked?: boolean;
  isLeaked?: () => Promise<boolean>;
  signUpLink?: ReturnType<typeof vi.fn>;
} = {}) {
  const repository = {
    existsByEmail: vi.fn().mockResolvedValue(exists),
    isEmailConfirmed: vi.fn().mockResolvedValue(confirmed),
    generateSignUpLink: signUpLink,
    generateFinishSignUpLink: vi.fn().mockResolvedValue('http://recovery-link'),
  };
  const emailService = {
    sendConfirmationEmail: vi.fn().mockResolvedValue(undefined),
    sendAccountExistsEmail: vi.fn().mockResolvedValue(undefined),
    sendFinishSignUpEmail: vi.fn().mockResolvedValue(undefined),
  };
  const throttle = {
    claim: vi.fn().mockResolvedValue(claimed),
    release: vi.fn().mockResolvedValue(undefined),
  };
  const useCase = new SignUpUseCase(
    repository as unknown as AuthRepository,
    emailService as unknown as EmailService,
    throttle as AuthEmailThrottleRepo,
    { isLeaked },
  );
  return { repository, emailService, throttle, useCase };
}

describe('SignUpUseCase', () => {
  it('cria a conta, manda a confirmação e começa o intervalo do cadastro', async () => {
    const { repository, emailService, throttle, useCase } = setup();

    await useCase.execute('test@example.com', 'Password123!', REDIRECT, 'pt');

    expect(repository.existsByEmail).toHaveBeenCalledWith('test@example.com');
    expect(repository.generateSignUpLink).toHaveBeenCalledWith(
      'test@example.com',
      'Password123!',
      REDIRECT,
    );
    expect(throttle.claim).toHaveBeenCalledWith('test@example.com', 'signup');
    expect(emailService.sendConfirmationEmail).toHaveBeenCalledWith(
      'test@example.com',
      'http://mock-link',
      'pt',
    );
  });

  it('should throw error if email or password are not provided', async () => {
    const { repository, useCase } = setup();

    await expect(useCase.execute('', 'Password123!', REDIRECT, 'pt')).rejects.toThrow(
      UserErrorCodes.SIGNUP_REQUIRED_FIELDS,
    );
    await expect(useCase.execute('test@example.com', '', REDIRECT, 'pt')).rejects.toThrow(
      UserErrorCodes.SIGNUP_REQUIRED_FIELDS,
    );
    expect(repository.generateSignUpLink).not.toHaveBeenCalled();
  });

  it('responde como sucesso para e-mail já cadastrado e avisa o dono, sem mexer na conta', async () => {
    const { repository, emailService, useCase } = setup({ exists: true });

    await expect(
      useCase.execute('existing@example.com', 'Password123!', REDIRECT, 'pt'),
    ).resolves.toBeUndefined();
    expect(repository.generateSignUpLink).not.toHaveBeenCalled();
    expect(emailService.sendConfirmationEmail).not.toHaveBeenCalled();
    expect(emailService.sendAccountExistsEmail).toHaveBeenCalledWith(
      'existing@example.com',
      'https://app.test/forgot-password',
      'pt',
    );
  });

  // Someone may have started it with their own password: confirming must not keep that password
  it('conta que existe e não confirmou recebe o link para confirmar e escolher a senha', async () => {
    const { repository, emailService, useCase } = setup({ exists: true, confirmed: false });

    await expect(
      useCase.execute('pending@example.com', 'Password123!', REDIRECT, 'pt'),
    ).resolves.toBeUndefined();

    expect(repository.generateFinishSignUpLink).toHaveBeenCalledWith(
      'pending@example.com',
      REDIRECT,
    );
    expect(repository.generateSignUpLink).not.toHaveBeenCalled();
    expect(emailService.sendFinishSignUpEmail).toHaveBeenCalledWith(
      'pending@example.com',
      'http://recovery-link',
      'pt',
    );
    expect(emailService.sendConfirmationEmail).not.toHaveBeenCalled();
    expect(emailService.sendAccountExistsEmail).not.toHaveBeenCalled();
  });

  it('conta confirmada entre a checagem e a troca da senha recebe o aviso, e nada muda nela', async () => {
    const { repository, emailService, useCase } = setup({ exists: true, confirmed: false });
    repository.generateFinishSignUpLink.mockRejectedValue(
      new UserError(UserErrorCodes.SIGNUP_DUPLICATE_EMAIL),
    );

    await expect(
      useCase.execute('pending@example.com', 'Password123!', REDIRECT, 'pt'),
    ).resolves.toBeUndefined();

    expect(emailService.sendFinishSignUpEmail).not.toHaveBeenCalled();
    expect(emailService.sendAccountExistsEmail).toHaveBeenCalled();
  });

  it.each([
    ['outro erro de usuário', new UserError(UserErrorCodes.AUTH_PROVIDER_ERROR)],
    ['uma falha de rede', new Error('connect ECONNREFUSED')],
    // Only a UserError says "already registered": a look-alike from elsewhere is a failure
    [
      'um erro de fora com o mesmo código',
      Object.assign(new Error('x'), { code: UserErrorCodes.SIGNUP_DUPLICATE_EMAIL }),
    ],
  ])('conta que não confirmou: %s ao gerar o link sobe, e nenhum e-mail sai', async (_, error) => {
    const { repository, emailService, useCase } = setup({ exists: true, confirmed: false });
    repository.generateFinishSignUpLink.mockRejectedValue(error);

    await expect(
      useCase.execute('pending@example.com', 'Password123!', REDIRECT, 'pt'),
    ).rejects.toBe(error);

    expect(emailService.sendFinishSignUpEmail).not.toHaveBeenCalled();
    expect(emailService.sendAccountExistsEmail).not.toHaveBeenCalled();
  });

  it('conta nova: sem a reserva do intervalo (outro pedido igual levou), não manda a confirmação', async () => {
    const { emailService, useCase } = setup({ claimed: false });

    await expect(
      useCase.execute('new@example.com', 'Password123!', REDIRECT, 'pt'),
    ).resolves.toBeUndefined();

    expect(emailService.sendConfirmationEmail).not.toHaveBeenCalled();
  });

  it.each([
    ['confirmada', true],
    ['não confirmada', false],
  ])(
    'dentro do intervalo, conta %s não recebe nada e a resposta é a mesma',
    async (_label, confirmed) => {
      const { repository, emailService, throttle, useCase } = setup({
        exists: true,
        confirmed,
        claimed: false,
      });

      await expect(
        useCase.execute('existing@example.com', 'Password123!', REDIRECT, 'pt'),
      ).resolves.toBeUndefined();

      expect(throttle.claim).toHaveBeenCalledWith('existing@example.com', 'signup');
      expect(repository.generateSignUpLink).not.toHaveBeenCalled();
      expect(emailService.sendAccountExistsEmail).not.toHaveBeenCalled();
      expect(emailService.sendConfirmationEmail).not.toHaveBeenCalled();
    },
  );

  it('dá a mesma resposta quando o e-mail é cadastrado entre a checagem e a criação', async () => {
    const { emailService, throttle, useCase } = setup({
      signUpLink: vi.fn().mockRejectedValue(new UserError(UserErrorCodes.SIGNUP_DUPLICATE_EMAIL)),
    });

    await expect(
      useCase.execute('racer@example.com', 'Password123!', REDIRECT, 'pt'),
    ).resolves.toBeUndefined();
    expect(emailService.sendAccountExistsEmail).toHaveBeenCalled();
    expect(emailService.sendConfirmationEmail).not.toHaveBeenCalled();
    // One claim: the account isn't new after all, so only the existing-account path claims
    expect(throttle.claim).toHaveBeenCalledOnce();
  });

  it.each([new UserError(UserErrorCodes.UPDATE_PASSWORD_WEAK), new Error('connect ECONNREFUSED')])(
    'repassa outros erros ao gerar o link (%s)',
    async (failure) => {
      const { emailService, useCase } = setup({
        signUpLink: vi.fn().mockRejectedValue(failure),
      });

      await expect(useCase.execute('new@example.com', 'Password123!', REDIRECT, 'pt')).rejects.toBe(
        failure,
      );
      expect(emailService.sendAccountExistsEmail).not.toHaveBeenCalled();
    },
  );

  it('conta nova: a confirmação não sai, devolve a vaga do intervalo e o erro segue', async () => {
    const { emailService, throttle, useCase } = setup();
    emailService.sendConfirmationEmail.mockRejectedValue(new Error('smtp down'));

    await expect(useCase.execute('test@example.com', 'Senha123!', REDIRECT, 'pt')).rejects.toThrow(
      'smtp down',
    );
    expect(throttle.release).toHaveBeenCalledWith('test@example.com', 'signup');
  });

  // The same refusal for both, before looking the e-mail up: otherwise a leaked password would tell
  // who has an account
  it.each([
    ['novo', false],
    ['já cadastrado', true],
  ])(
    'senha vazada com e-mail %s: recusa igual, sem olhar a conta nem mandar e-mail',
    async (_, exists) => {
      const { repository, emailService, throttle, useCase } = setup({ exists, leaked: true });

      await expect(
        useCase.execute('test@example.com', 'Password123!', REDIRECT, 'pt'),
      ).rejects.toMatchObject({ code: UserErrorCodes.PASSWORD_LEAKED });

      expect(repository.existsByEmail).not.toHaveBeenCalled();
      expect(repository.generateSignUpLink).not.toHaveBeenCalled();
      expect(throttle.claim).not.toHaveBeenCalled();
      expect(emailService.sendAccountExistsEmail).not.toHaveBeenCalled();
      expect(emailService.sendConfirmationEmail).not.toHaveBeenCalled();
    },
  );

  // Registered or not must take the same time. The leak check is as slow for both, so it stays out
  // of the minimum: inside it, a slow check would use the minimum up and show the difference
  describe('o tempo da resposta', () => {
    afterEach(() => vi.useRealTimers());

    it('o mínimo começa depois da consulta de vazamentos, não junto com ela', async () => {
      vi.useFakeTimers();
      const { withMinimumDuration: real } = await vi.importActual<
        typeof import('../../../shared/application/minimum-duration')
      >('../../../shared/application/minimum-duration');
      vi.mocked(withMinimumDuration).mockImplementationOnce(real);
      const { useCase } = setup({
        isLeaked: () => new Promise((resolve) => setTimeout(() => resolve(false), 1000)),
      });

      let answered = false;
      const done = useCase
        .execute('test@example.com', 'Password123!', REDIRECT, 'pt')
        .then(() => (answered = true));

      await vi.advanceTimersByTimeAsync(2499);
      expect(answered).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(answered).toBe(true);
      await done;
    });
  });

  it('conta que já existe: o aviso ou o link não sai, devolve a vaga do intervalo', async () => {
    const confirmed = setup({ exists: true });
    confirmed.emailService.sendAccountExistsEmail.mockRejectedValue(new Error('smtp down'));
    await expect(
      confirmed.useCase.execute('existing@example.com', 'Senha123!', REDIRECT, 'pt'),
    ).rejects.toThrow('smtp down');
    expect(confirmed.throttle.release).toHaveBeenCalledWith('existing@example.com', 'signup');

    const pending = setup({ exists: true, confirmed: false });
    pending.repository.generateFinishSignUpLink.mockRejectedValue(new Error('auth down'));
    await expect(
      pending.useCase.execute('existing@example.com', 'Senha123!', REDIRECT, 'pt'),
    ).rejects.toThrow('auth down');
    expect(pending.throttle.release).toHaveBeenCalledWith('existing@example.com', 'signup');
  });

  it('o e-mail saiu, ou não houve reserva: nada é devolvido', async () => {
    const sent = setup();
    await sent.useCase.execute('test@example.com', 'Senha123!', REDIRECT, 'pt');
    expect(sent.throttle.release).not.toHaveBeenCalled();

    const refused = setup({ exists: true, claimed: false });
    await refused.useCase.execute('existing@example.com', 'Senha123!', REDIRECT, 'pt');
    expect(refused.throttle.release).not.toHaveBeenCalled();
  });
});

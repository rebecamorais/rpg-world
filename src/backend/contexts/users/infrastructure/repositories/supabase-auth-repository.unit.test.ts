import { AuthError, JwtPayload, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UserError, UserErrorCodes } from '../../domain/UserError';
import { DeleteUserDatabaseError } from '../../domain/auth.repo';
import { SupabaseAuthRepository } from './supabase-auth-repository';

vi.mock('server-only', () => ({}));

describe('SupabaseAuthRepository', () => {
  let mockAuthClient: InstanceType<typeof SupabaseClient>;
  let mockDbClient: InstanceType<typeof SupabaseClient>;
  let repository: SupabaseAuthRepository;

  beforeEach(() => {
    // Setting up deeply mocked SupabaseClients
    mockAuthClient = {
      auth: {
        getClaims: vi.fn(),
        verifyOtp: vi.fn(),
        signInWithPassword: vi.fn(),
        exchangeCodeForSession: vi.fn(),
        signOut: vi.fn(),
        updateUser: vi.fn(),
      },
    } as unknown as InstanceType<typeof SupabaseClient>;

    mockDbClient = {
      rpc: vi.fn(),
      auth: {
        admin: {
          generateLink: vi.fn(),
          deleteUser: vi.fn(),
          updateUserById: vi.fn(),
          getUserById: vi.fn(),
        },
      },
    } as unknown as InstanceType<typeof SupabaseClient>;

    repository = new SupabaseAuthRepository(mockAuthClient, mockDbClient);
  });

  const mockAuthError = (message: string, code = 'mock_error'): AuthError =>
    new AuthError(message, 400, code);

  describe('getSessionUser', () => {
    const claimsResult = (claims: Partial<JwtPayload>) =>
      ({ data: { claims, header: {}, signature: new Uint8Array() }, error: null }) as Awaited<
        ReturnType<SupabaseClient['auth']['getClaims']>
      >;

    it('deve retornar o usuário mapeado das claims do JWT', async () => {
      vi.mocked(mockAuthClient.auth.getClaims).mockResolvedValueOnce(
        claimsResult({
          sub: 'user-123',
          email: 'test@example.com',
          user_metadata: { full_name: 'Test', avatar_url: 'https://x/a.png' },
        }),
      );

      const result = await repository.getSessionUser();
      expect(result).toEqual({
        id: 'user-123',
        email: 'test@example.com',
        fullName: 'Test',
        avatarUrl: 'https://x/a.png',
      });
    });

    it('confere a sessão uma vez só, mesmo chamado várias vezes no mesmo pedido', async () => {
      vi.mocked(mockAuthClient.auth.getClaims).mockResolvedValue(claimsResult({ sub: 'user-123' }));

      const [first, second] = await Promise.all([
        repository.getSessionUser(),
        repository.getSessionUser(),
      ]);
      await repository.getSessionUser();

      expect(first).toEqual(second);
      expect(mockAuthClient.auth.getClaims).toHaveBeenCalledTimes(1);
    });

    it('confere de novo depois de sair da conta', async () => {
      vi.mocked(mockAuthClient.auth.getClaims).mockResolvedValue(claimsResult({ sub: 'user-123' }));
      vi.mocked(mockAuthClient.auth.signOut).mockResolvedValue({ error: null });

      await repository.getSessionUser();
      await repository.signOut();
      await repository.getSessionUser();

      expect(mockAuthClient.auth.getClaims).toHaveBeenCalledTimes(2);
    });

    it('deve retornar null se o JWT não for válido', async () => {
      vi.mocked(mockAuthClient.auth.getClaims).mockResolvedValueOnce({
        data: null,
        error: mockAuthError('invalid_jwt'),
      });

      const result = await repository.getSessionUser();
      expect(result).toBeNull();
    });

    it('deve retornar null se não houver sessão', async () => {
      vi.mocked(mockAuthClient.auth.getClaims).mockResolvedValueOnce({
        data: null,
        error: null,
      });

      const result = await repository.getSessionUser();
      expect(result).toBeNull();
    });
  });

  describe('getAccountVersion', () => {
    it('devolve o updated_at da conta', async () => {
      vi.mocked(mockDbClient.auth.admin.getUserById).mockResolvedValueOnce({
        data: { user: { updated_at: '2026-12-19T10:00:00Z' } as User },
        error: null,
      });

      expect(await repository.getAccountVersion('user-1')).toBe('2026-12-19T10:00:00Z');
    });

    it('falha se a conta não existe', async () => {
      vi.mocked(mockDbClient.auth.admin.getUserById).mockResolvedValueOnce({
        data: { user: null },
        error: null,
      } as never);

      await expect(repository.getAccountVersion('user-1')).rejects.toThrow();
    });
  });

  describe('getSessionId', () => {
    const claimsResult = (claims: Partial<JwtPayload>) =>
      ({ data: { claims, header: {}, signature: new Uint8Array() }, error: null }) as Awaited<
        ReturnType<SupabaseClient['auth']['getClaims']>
      >;

    it('devolve o session_id do JWT e verifica o JWT uma vez só junto com o usuário', async () => {
      vi.mocked(mockAuthClient.auth.getClaims).mockResolvedValue(
        claimsResult({ sub: 'user-123', session_id: 'session-9' }),
      );

      expect(await repository.getSessionId()).toBe('session-9');
      await repository.getSessionUser();
      expect(mockAuthClient.auth.getClaims).toHaveBeenCalledTimes(1);
    });

    it('devolve null sem sessão', async () => {
      vi.mocked(mockAuthClient.auth.getClaims).mockResolvedValue({ data: null, error: null });

      expect(await repository.getSessionId()).toBeNull();
    });
  });

  describe('verifyEmailLink', () => {
    const jwt = (payload: object) =>
      `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;

    it('devolve a conta e a sessão que o token abriu', async () => {
      vi.mocked(mockAuthClient.auth.verifyOtp).mockResolvedValueOnce({
        data: {
          user: { id: 'user-1' } as User,
          session: { access_token: jwt({ session_id: 'session-1' }) } as Session,
        },
        error: null,
      });

      expect(await repository.verifyEmailLink('hash', 'recovery')).toEqual({
        userId: 'user-1',
        sessionId: 'session-1',
      });
      expect(mockAuthClient.auth.verifyOtp).toHaveBeenCalledWith({
        token_hash: 'hash',
        type: 'recovery',
      });
    });

    it('falha se a resposta não traz a sessão', async () => {
      vi.mocked(mockAuthClient.auth.verifyOtp).mockResolvedValueOnce({
        data: { user: null, session: null },
        error: null,
      });

      await expect(repository.verifyEmailLink('hash', 'recovery')).rejects.toThrow(
        'no session returned',
      );
    });

    it('traduz o link expirado', async () => {
      vi.mocked(mockAuthClient.auth.verifyOtp).mockResolvedValueOnce({
        data: { user: null, session: null },
        error: mockAuthError('expired', 'otp_expired'),
      });

      await expect(repository.verifyEmailLink('hash', 'recovery')).rejects.toBeInstanceOf(
        UserError,
      );
    });
  });

  describe('exchangeCodeForSession', () => {
    it('deve realizar a troca do pkce code sem erro', async () => {
      vi.mocked(mockAuthClient.auth.exchangeCodeForSession).mockResolvedValueOnce({
        data: { user: {} as User, session: {} as Session },
        error: null,
      });

      await repository.exchangeCodeForSession('secret-code');
      expect(mockAuthClient.auth.exchangeCodeForSession).toHaveBeenCalledWith('secret-code');
    });

    it('deve lançar erro caso falhe a troca', async () => {
      vi.mocked(mockAuthClient.auth.exchangeCodeForSession).mockResolvedValueOnce({
        data: { user: null, session: null },
        error: mockAuthError('Invalid code'),
      });

      await expect(repository.exchangeCodeForSession('wrong-code')).rejects.toThrow(
        'Failed to exchange code for session: Invalid code',
      );
    });
  });

  describe('signOut', () => {
    it('deve deslogar com sucesso', async () => {
      vi.mocked(mockAuthClient.auth.signOut).mockResolvedValueOnce({
        error: null,
      });

      await repository.signOut();
      expect(mockAuthClient.auth.signOut).toHaveBeenCalledOnce();
    });

    it('deve lançar err se falhar o signOut', async () => {
      vi.mocked(mockAuthClient.auth.signOut).mockResolvedValueOnce({
        error: mockAuthError('Server disconnect'),
      });

      await expect(repository.signOut()).rejects.toThrow('Failed to sign out: Server disconnect');
    });
  });

  describe('existsByEmail', () => {
    const rpcResult = (data: boolean | null, error: { message: string } | null = null) =>
      ({ data, error }) as never;

    it('consulta o índice de e-mail pela função do banco', async () => {
      vi.mocked(mockDbClient.rpc).mockResolvedValueOnce(rpcResult(true));

      expect(await repository.existsByEmail('test@example.com')).toBe(true);
      expect(mockDbClient.rpc).toHaveBeenCalledWith('auth_user_exists', {
        p_email: 'test@example.com',
      });
    });

    it('deve retornar false se o usuário não existir', async () => {
      vi.mocked(mockDbClient.rpc).mockResolvedValueOnce(rpcResult(false));

      expect(await repository.existsByEmail('notfound@example.com')).toBe(false);
    });

    it('deve lançar erro caso falhe a busca', async () => {
      vi.mocked(mockDbClient.rpc).mockResolvedValueOnce(
        rpcResult(null, { message: 'Database unreachable' }),
      );

      await expect(repository.existsByEmail('test@example.com')).rejects.toThrow(
        'Failed to check if user exists: Database unreachable',
      );
    });
  });

  describe('isEmailConfirmed', () => {
    it('pergunta à função do banco', async () => {
      vi.mocked(mockDbClient.rpc).mockResolvedValueOnce({ data: false, error: null } as never);

      expect(await repository.isEmailConfirmed('pending@example.com')).toBe(false);
      expect(mockDbClient.rpc).toHaveBeenCalledWith('auth_user_email_confirmed', {
        p_email: 'pending@example.com',
      });
    });

    it('lança erro caso falhe a busca, em vez de supor um dos casos', async () => {
      vi.mocked(mockDbClient.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'Database unreachable' },
      } as never);

      await expect(repository.isEmailConfirmed('a@example.com')).rejects.toThrow(
        'Failed to check if the e-mail is confirmed: Database unreachable',
      );
    });
  });

  describe('mapeamento de erros esperados do Supabase Auth', () => {
    const failWith = (code: string) => ({ data: {}, error: mockAuthError(code, code) }) as never;

    it.each([
      ['invalid_credentials', UserErrorCodes.SIGNIN_INVALID_CREDENTIALS],
      // same answer as a wrong password, so it can't confirm that a sign-up created the account
      ['email_not_confirmed', UserErrorCodes.SIGNIN_INVALID_CREDENTIALS],
      ['over_request_rate_limit', UserErrorCodes.AUTH_RATE_LIMITED],
    ])('signInWithPassword: %s vira %s', async (code, expected) => {
      vi.mocked(mockAuthClient.auth.signInWithPassword).mockResolvedValueOnce(failWith(code));

      const error = await repository.signInWithPassword('a@b.co', 'x').catch((e) => e);

      expect(error).toBeInstanceOf(UserError);
      expect(error.code).toBe(expected);
    });

    it('updatePassword: troca pela API de administrador, não pela sessão', async () => {
      vi.mocked(mockDbClient.auth.admin.updateUserById).mockResolvedValueOnce({
        data: { user: null },
        error: null,
      } as never);
      await repository.updatePassword('user-1', '123456');
      expect(mockDbClient.auth.admin.updateUserById).toHaveBeenCalledWith('user-1', {
        password: '123456',
      });
      expect(mockAuthClient.auth.updateUser).not.toHaveBeenCalled();
    });

    it.each([
      ['weak_password', UserErrorCodes.UPDATE_PASSWORD_WEAK],
      ['same_password', UserErrorCodes.UPDATE_PASSWORD_SAME],
    ])('updatePassword: %s vira %s', async (code, expected) => {
      vi.mocked(mockDbClient.auth.admin.updateUserById).mockResolvedValueOnce(
        failWith(code) as never,
      );
      await expect(repository.updatePassword('user-1', '123456')).rejects.toThrow(expected);
    });

    it('generateRecoveryLink: user_not_found vira AUTH_USER_NOT_FOUND', async () => {
      vi.mocked(mockDbClient.auth.admin.generateLink).mockResolvedValueOnce(
        failWith('user_not_found'),
      );
      await expect(repository.generateRecoveryLink('x@y.co', '/r')).rejects.toThrow(
        UserErrorCodes.AUTH_USER_NOT_FOUND,
      );
    });

    it.each([
      'otp_expired',
      'flow_state_expired',
      'flow_state_not_found',
      'pkce_code_verifier_not_found',
      'bad_code_verifier',
    ])('exchangeCodeForSession: %s vira AUTH_LINK_EXPIRED', async (code) => {
      vi.mocked(mockAuthClient.auth.exchangeCodeForSession).mockResolvedValueOnce(failWith(code));
      await expect(repository.exchangeCodeForSession('code')).rejects.toThrow(
        UserErrorCodes.AUTH_LINK_EXPIRED,
      );
    });

    it('erros desconhecidos continuam sendo Error comum (viram 500)', async () => {
      vi.mocked(mockAuthClient.auth.signInWithPassword).mockResolvedValueOnce(
        failWith('unexpected_failure'),
      );
      const error = await repository.signInWithPassword('a@b.co', 'x').catch((e) => e);
      expect(error).not.toBeInstanceOf(UserError);
      expect(error.message).toContain('Failed to sign in with password');
    });
  });

  describe('accountExists', () => {
    it('pergunta ao banco uma vez por instância, para cada conta', async () => {
      vi.mocked(mockDbClient.rpc).mockResolvedValue({ data: true, error: null } as never);

      await expect(repository.accountExists('u1')).resolves.toBe(true);
      await expect(repository.accountExists('u1')).resolves.toBe(true);

      expect(mockDbClient.rpc).toHaveBeenCalledOnce();
      expect(mockDbClient.rpc).toHaveBeenCalledWith('auth_user_id_exists', { p_user_id: 'u1' });
    });

    it('false quando a conta não existe mais', async () => {
      vi.mocked(mockDbClient.rpc).mockResolvedValue({ data: false, error: null } as never);

      await expect(repository.accountExists('u1')).resolves.toBe(false);
    });

    it('uma falha do banco não derruba a sessão de quem existe', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(mockDbClient.rpc).mockResolvedValue({
        data: null,
        error: { message: 'timeout' },
      } as never);

      await expect(repository.accountExists('u1')).resolves.toBe(true);
      expect(consoleError).toHaveBeenCalled();
    });
  });

  describe('hasPassword', () => {
    it('lê pelo service role', async () => {
      vi.mocked(mockDbClient.rpc).mockResolvedValue({ data: true, error: null } as never);

      await expect(repository.hasPassword('u1')).resolves.toBe(true);
      expect(mockDbClient.rpc).toHaveBeenCalledWith('auth_user_has_password', { p_user_id: 'u1' });
    });

    it('uma falha do banco não vira "não tem senha", que pularia a conferência', async () => {
      vi.mocked(mockDbClient.rpc).mockResolvedValue({
        data: null,
        error: { message: 'timeout' },
      } as never);

      await expect(repository.hasPassword('u1')).rejects.toThrow('Failed to check password');
    });
  });

  describe('verifyPassword', () => {
    const isolatedAuth = { signInWithPassword: vi.fn(), signOut: vi.fn() };
    const createIsolated = vi.fn(() => ({ auth: isolatedAuth }) as unknown as SupabaseClient);

    beforeEach(() => {
      vi.resetAllMocks();
      createIsolated.mockImplementation(
        () => ({ auth: isolatedAuth }) as unknown as SupabaseClient,
      );
      isolatedAuth.signOut.mockResolvedValue({ error: null });
      repository = new SupabaseAuthRepository(mockAuthClient, mockDbClient, createIsolated);
    });

    it('confere em outro cliente, sem tocar o da sessão, e encerra só a sessão que abriu', async () => {
      isolatedAuth.signInWithPassword.mockResolvedValue({ data: {}, error: null });

      await expect(repository.verifyPassword('a@b.co', 'secret')).resolves.toBe(true);

      expect(isolatedAuth.signInWithPassword).toHaveBeenCalledWith({
        email: 'a@b.co',
        password: 'secret',
      });
      expect(isolatedAuth.signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(mockAuthClient.auth.signInWithPassword).not.toHaveBeenCalled();
      expect(mockAuthClient.auth.signOut).not.toHaveBeenCalled();
    });

    it('um cliente novo a cada conferência', async () => {
      isolatedAuth.signInWithPassword.mockResolvedValue({ data: {}, error: null });

      await repository.verifyPassword('a@b.co', 'one');
      await repository.verifyPassword('a@b.co', 'two');

      expect(createIsolated).toHaveBeenCalledTimes(2);
    });

    it.each(['invalid_credentials', 'email_not_confirmed'])('%s é senha errada', async (code) => {
      isolatedAuth.signInWithPassword.mockResolvedValue({
        data: {},
        error: mockAuthError('nope', code),
      });

      await expect(repository.verifyPassword('a@b.co', 'bad')).resolves.toBe(false);
      expect(isolatedAuth.signOut).not.toHaveBeenCalled();
    });

    it('limite de tentativas não é senha errada', async () => {
      isolatedAuth.signInWithPassword.mockResolvedValue({
        data: {},
        error: mockAuthError('slow down', 'over_request_rate_limit'),
      });

      await expect(repository.verifyPassword('a@b.co', 'x')).rejects.toThrow(
        UserErrorCodes.AUTH_RATE_LIMITED,
      );
    });

    it('falha ao encerrar a sessão aberta não reprova a senha certa nem expõe a senha', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      isolatedAuth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
      isolatedAuth.signOut.mockResolvedValue({ error: mockAuthError('down') });

      await expect(repository.verifyPassword('a@b.co', 'secret')).resolves.toBe(true);

      expect(consoleError).toHaveBeenCalled();
      const printed = JSON.stringify(consoleError.mock.calls);
      expect(printed).not.toContain('secret');
      expect(printed).not.toContain('a@b.co');
    });
  });

  describe('deleteUser', () => {
    const deleteFailure = (error: AuthError) =>
      vi.mocked(mockDbClient.auth.admin.deleteUser).mockResolvedValueOnce({
        data: { user: null },
        error,
      });

    it('exclui pelo service role', async () => {
      vi.mocked(mockDbClient.auth.admin.deleteUser).mockResolvedValueOnce({
        data: { user: null },
        error: null,
      } as never);

      await repository.deleteUser('u1');

      expect(mockDbClient.auth.admin.deleteUser).toHaveBeenCalledWith('u1');
    });

    it('conta que já não existe vira AUTH_USER_NOT_FOUND', async () => {
      deleteFailure(mockAuthError('User not found', 'user_not_found'));

      await expect(repository.deleteUser('u1')).rejects.toThrow(UserErrorCodes.AUTH_USER_NOT_FOUND);
    });

    it('500 do Auth, a única forma como um deadlock aparece, vira DeleteUserDatabaseError', async () => {
      const failure = new AuthError('Database error deleting user', 500, undefined);
      deleteFailure(failure);

      await expect(repository.deleteUser('u1')).rejects.toBeInstanceOf(DeleteUserDatabaseError);
    });

    it('outros erros continuam sendo Error comum', async () => {
      deleteFailure(new AuthError('forbidden', 403, 'not_admin'));

      const error = await repository.deleteUser('u1').catch((e) => e);
      expect(error).not.toBeInstanceOf(DeleteUserDatabaseError);
      expect(error).not.toBeInstanceOf(UserError);
    });
  });
});

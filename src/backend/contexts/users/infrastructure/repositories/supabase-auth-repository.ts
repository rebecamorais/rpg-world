import { AuthError, SupabaseClient } from '@supabase/supabase-js';
import 'server-only';

import { SupabaseFactory } from '@lib/supabase';

import { User } from '../../domain/User';
import { UserError, UserErrorCode, UserErrorCodes } from '../../domain/UserError';
import {
  AuthRepository,
  DeleteUserDatabaseError,
  EmailLinkType,
  VerifiedSession,
} from '../../domain/auth.repo';

// Supabase Auth failures that are expected outcomes (wrong password, weak password...) become
// UserErrors the UI can translate. Anything else stays a plain Error and surfaces as a 500.
const EXPECTED_AUTH_ERRORS: Record<string, UserErrorCode> = {
  invalid_credentials: UserErrorCodes.SIGNIN_INVALID_CREDENTIALS,
  // Same answer as a wrong password: sign-up creates the user with the password it was given only
  // for new e-mails, so "not confirmed" right after a sign-up would reveal that the e-mail had no
  // account before (the sign-up form itself answers the same way for both).
  email_not_confirmed: UserErrorCodes.SIGNIN_INVALID_CREDENTIALS,
  weak_password: UserErrorCodes.UPDATE_PASSWORD_WEAK,
  same_password: UserErrorCodes.UPDATE_PASSWORD_SAME,
  email_exists: UserErrorCodes.SIGNUP_DUPLICATE_EMAIL,
  user_already_exists: UserErrorCodes.SIGNUP_DUPLICATE_EMAIL,
  user_not_found: UserErrorCodes.AUTH_USER_NOT_FOUND,
  over_request_rate_limit: UserErrorCodes.AUTH_RATE_LIMITED,
  over_email_send_rate_limit: UserErrorCodes.AUTH_RATE_LIMITED,
  // E-mail link opened after it expired, or a second time
  otp_expired: UserErrorCodes.AUTH_LINK_EXPIRED,
  flow_state_expired: UserErrorCodes.AUTH_LINK_EXPIRED,
  flow_state_not_found: UserErrorCodes.AUTH_LINK_EXPIRED,
  // Link opened in another browser (no PKCE verifier cookie), or a made-up `code`: anyone can send
  // one, so it must not count as a server error
  pkce_code_verifier_not_found: UserErrorCodes.AUTH_LINK_EXPIRED,
  bad_code_verifier: UserErrorCodes.AUTH_LINK_EXPIRED,
};

function authFailure(error: AuthError, context: string): Error {
  const code = error.code ? EXPECTED_AUTH_ERRORS[error.code] : undefined;
  return code ? new UserError(code) : new Error(`${context}: ${error.message}`);
}

/**
 * Link to our own confirm route, carrying the hashed token instead of Supabase's action link.
 * The action link answers with the session tokens in the URL hash, and accepting tokens from the
 * hash lets any page log a visitor into whatever account those tokens belong to (login CSRF).
 * The confirm route verifies the token on the server, so only a one-time e-mailed token works.
 */
function confirmLink(confirmUrl: string, tokenHash: string | undefined, type: EmailLinkType) {
  if (!tokenHash) {
    throw new Error(`Failed to generate ${type} link: No token returned`);
  }
  const url = new URL(confirmUrl);
  url.searchParams.set('token_hash', tokenHash);
  url.searchParams.set('type', type);
  return url.toString();
}

type JwtClaims = NonNullable<
  Awaited<ReturnType<SupabaseClient['auth']['getClaims']>>['data']
>['claims'];

/** The `session_id` of a JWT Supabase just issued: not verified again, it came from Auth itself. */
function sessionIdOf(accessToken: string): string | null {
  try {
    const payload = JSON.parse(
      Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString(),
    );
    return typeof payload.session_id === 'string' ? payload.session_id : null;
  } catch {
    return null;
  }
}

export class SupabaseAuthRepository implements AuthRepository {
  /**
   * The session user, read once per instance. The container (and this repository) is created
   * once per request, so the header, footer, layouts and metadata of a page share one check.
   * Anything that changes the session clears it.
   */
  private sessionUser: Promise<User | null> | undefined;

  /** Same lifetime as sessionUser: one lookup per request for each account. */
  private readonly existingAccounts = new Map<string, Promise<boolean>>();

  constructor(
    private readonly authClient: SupabaseClient,
    private readonly dbClient: SupabaseClient,
    private readonly createIsolatedClient: () => SupabaseClient = SupabaseFactory.createAnon,
  ) {}

  async generateSignUpLink(email: string, password: string, confirmUrl: string): Promise<string> {
    const { data, error } = await this.dbClient.auth.admin.generateLink({
      type: 'signup',
      email,
      password,
    });

    if (error) {
      throw authFailure(error, 'Failed to generate signup link');
    }

    return confirmLink(confirmUrl, data.properties?.hashed_token, 'signup');
  }

  async generateRecoveryLink(email: string, confirmUrl: string): Promise<string> {
    const { data, error } = await this.dbClient.auth.admin.generateLink({
      type: 'recovery',
      email,
    });

    if (error) {
      throw authFailure(error, 'Failed to generate recovery link');
    }

    return confirmLink(confirmUrl, data.properties?.hashed_token, 'recovery');
  }

  async generateFinishSignUpLink(email: string, confirmUrl: string): Promise<string> {
    // A first link only to learn the user's id (generateLink returns it), then the password is
    // scrambled, then the link that is sent: the newest token replaces the first one
    const { data: found, error: findError } = await this.dbClient.auth.admin.generateLink({
      type: 'recovery',
      email,
    });
    if (findError || !found.user) {
      throw findError
        ? authFailure(findError, 'Failed to find the account to finish')
        : new Error('Failed to find the account to finish');
    }
    // Checked again right before the overwrite: confirmed since the caller looked, it is the
    // owner's account and its password stays. The caller then answers as for a confirmed one
    if (found.user.email_confirmed_at) {
      throw new UserError(UserErrorCodes.SIGNUP_DUPLICATE_EMAIL);
    }

    const { error: scrambleError } = await this.dbClient.auth.admin.updateUserById(found.user.id, {
      password: `${crypto.randomUUID()}${crypto.randomUUID()}`,
    });
    if (scrambleError) {
      throw authFailure(scrambleError, 'Failed to replace the sign-up password');
    }

    return this.generateRecoveryLink(email, confirmUrl);
  }

  async verifyEmailLink(tokenHash: string, type: EmailLinkType): Promise<VerifiedSession> {
    this.sessionUser = undefined;
    this.claims = undefined;
    const { data, error } = await this.authClient.auth.verifyOtp({ token_hash: tokenHash, type });

    if (error) {
      throw authFailure(error, 'Failed to verify e-mail link');
    }

    // Read from the session Supabase just returned for this very token, not from the cookies
    const sessionId = data.session && sessionIdOf(data.session.access_token);
    if (!data.user || !sessionId) {
      throw new Error('Failed to verify e-mail link: no session returned');
    }
    return { userId: data.user.id, sessionId };
  }

  /**
   * Verifies the session's JWT locally against the project's public key (cached JWKS), instead of
   * asking the Auth server on every request like getUser() did. With a legacy HS256 secret,
   * getClaims() still falls back to the Auth server. A revoked session stays valid until its JWT
   * expires.
   */
  getSessionUser(): Promise<User | null> {
    this.sessionUser ??= this.readSessionUser();
    return this.sessionUser;
  }

  async getAccountVersion(userId: string): Promise<string> {
    const { data, error } = await this.dbClient.auth.admin.getUserById(userId);
    if (error || !data.user) {
      throw authFailure(
        error ?? new AuthError('User not found', 404, 'user_not_found'),
        'Failed to read the account',
      );
    }
    return data.user.updated_at ?? '';
  }

  async getSessionId(): Promise<string | null> {
    const claims = await this.readClaims();
    return typeof claims?.session_id === 'string' ? claims.session_id : null;
  }

  /** Same lifetime as sessionUser: the JWT is verified once per request. */
  private claims: Promise<JwtClaims | null> | undefined;

  private readClaims(): Promise<JwtClaims | null> {
    this.claims ??= this.authClient.auth
      .getClaims()
      .then(({ data, error }) => (error || !data ? null : (data.claims as JwtClaims)));
    return this.claims;
  }

  private async readSessionUser(): Promise<User | null> {
    const claims = await this.readClaims();

    if (!claims) {
      return null;
    }

    return {
      id: claims.sub,
      email: claims.email,
      fullName: claims.user_metadata?.full_name,
      avatarUrl: claims.user_metadata?.avatar_url,
    };
  }

  async generateMagicLink(email: string, confirmUrl: string): Promise<string> {
    // Note: for an unknown e-mail, Supabase creates the user and returns a signup link instead,
    // so callers must check the account exists first
    const { data, error } = await this.dbClient.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });

    if (error) {
      throw authFailure(error, 'Failed to generate magic link');
    }

    return confirmLink(confirmUrl, data.properties?.hashed_token, 'magiclink');
  }

  async signInWithPassword(email: string, password: string): Promise<void> {
    this.sessionUser = undefined;
    this.claims = undefined;
    const { error } = await this.authClient.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw authFailure(error, 'Failed to sign in with password');
    }
  }

  /**
   * One lookup on the e-mail index (public.auth_user_exists, service role only). Listing every
   * user grew with the user base, and could outlast the e-mail forms' minimum answer time.
   */
  async existsByEmail(email: string): Promise<boolean> {
    const { data, error } = await this.dbClient.rpc('auth_user_exists', { p_email: email });

    if (error) {
      throw new Error(`Failed to check if user exists: ${error.message}`);
    }

    return data === true;
  }

  async isEmailConfirmed(email: string): Promise<boolean> {
    const { data, error } = await this.dbClient.rpc('auth_user_email_confirmed', {
      p_email: email,
    });

    if (error) {
      throw new Error(`Failed to check if the e-mail is confirmed: ${error.message}`);
    }

    return data === true;
  }

  async exchangeCodeForSession(code: string): Promise<void> {
    this.sessionUser = undefined;
    this.claims = undefined;
    const { error } = await this.authClient.auth.exchangeCodeForSession(code);

    if (error) {
      throw authFailure(error, 'Failed to exchange code for session');
    }
  }

  async updatePassword(userId: string, newPassword: string): Promise<void> {
    this.sessionUser = undefined;
    // The admin API, not the session: with "secure password change" on, Supabase asks a session
    // older than 24 h for an e-mailed code. The use case already checked the current password,
    // which is the proof; changing it straight through Supabase still needs that code.
    const { error } = await this.dbClient.auth.admin.updateUserById(userId, {
      password: newPassword,
    });

    if (error) {
      throw authFailure(error, 'Failed to update password');
    }
  }

  async signOut(): Promise<void> {
    this.sessionUser = undefined;
    this.claims = undefined;
    const { error } = await this.authClient.auth.signOut();

    if (error) {
      throw authFailure(error, 'Failed to sign out');
    }
  }

  accountExists(userId: string): Promise<boolean> {
    let exists = this.existingAccounts.get(userId);
    if (!exists) {
      exists = this.readAccountExists(userId);
      this.existingAccounts.set(userId, exists);
    }
    return exists;
  }

  private async readAccountExists(userId: string): Promise<boolean> {
    const { data, error } = await this.dbClient.rpc('auth_user_id_exists', { p_user_id: userId });

    // A database hiccup must not log everyone out; the JWT itself was already verified
    if (error) {
      console.error('Failed to check if the account exists:', error.message);
      return true;
    }

    return data === true;
  }

  async hasPassword(userId: string): Promise<boolean> {
    const { data, error } = await this.dbClient.rpc('auth_user_has_password', {
      p_user_id: userId,
    });

    if (error) {
      throw new Error(`Failed to check password: ${error.message}`);
    }

    return data === true;
  }

  /**
   * A sign-in on a throwaway client without cookies, so the session of this request stays as it is.
   * The session the sign-in opened is ended right away.
   */
  async verifyPassword(email: string, password: string): Promise<boolean> {
    const client = this.createIsolatedClient();
    const { error } = await client.auth.signInWithPassword({ email, password });

    if (error) {
      const code = error.code ? EXPECTED_AUTH_ERRORS[error.code] : undefined;
      if (code === UserErrorCodes.SIGNIN_INVALID_CREDENTIALS) return false;
      throw authFailure(error, 'Failed to verify password');
    }

    const { error: signOutError } = await client.auth.signOut({ scope: 'local' });
    if (signOutError) {
      console.error('Failed to end the password check session:', signOutError.message);
    }

    return true;
  }

  async deleteUser(userId: string): Promise<void> {
    const { error } = await this.dbClient.auth.admin.deleteUser(userId);
    if (!error) return;

    if (error.status === 500) {
      throw new DeleteUserDatabaseError(error.message);
    }
    throw authFailure(error, 'Failed to delete user');
  }
}

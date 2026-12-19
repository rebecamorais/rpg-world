import { localizedHref } from '@/i18n/routing';
import { useLocale } from 'next-intl';

import { rpgWorldApi } from '@client';

import { PENDING_PREFIX, tabStorage } from '@frontend/lib/rolls/pending-roll';
import { clearRollStorage } from '@frontend/lib/rolls/roll-history';

// A full page load, not router.push: the session cookie changed, so the server components and
// the query cache of the previous user must not survive the navigation
function reloadAt(path: string) {
  window.location.href = path;
}

export function useAuth() {
  const locale = useLocale();

  const signInWithPassword = async (email: string, password: string): Promise<void> => {
    await rpgWorldApi.post<void>('/api/auth/login', { email, password });
    reloadAt('/characters');
  };

  /** `currentPassword` only for an account that has one. Lands on the profile, which confirms it. */
  const updatePassword = async (newPassword: string, currentPassword?: string): Promise<void> => {
    await rpgWorldApi.post<void>('/api/auth/update-password', { newPassword, currentPassword });
    reloadAt('/settings/profile?passwordChanged=1');
  };

  /** After the recovery link: the server checks the proof it left in a cookie, no password needed. */
  const resetPassword = async (newPassword: string): Promise<void> => {
    await rpgWorldApi.post<void>('/api/auth/reset-password', { newPassword });
  };

  const signOut = async (): Promise<void> => {
    try {
      await rpgWorldApi.post<void>('/api/auth/signout');
    } catch (err) {
      console.error('Sign out error:', err);
    } finally {
      // The roll history and saved targets stay in this browser only: none survive a sign out
      clearRollStorage();
      clearRollStorage(tabStorage, [PENDING_PREFIX]);
      reloadAt(localizedHref('/login', locale));
    }
  };

  return { signInWithPassword, updatePassword, resetPassword, signOut };
}

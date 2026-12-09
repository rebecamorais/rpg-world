import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { rpgWorldApi } from '@client';

import { useAuth } from './useAuth';

vi.mock('@client', () => ({ rpgWorldApi: { post: vi.fn() } }));

const locale = vi.hoisted(() => ({ current: 'en' }));
vi.mock('next-intl', () => ({ useLocale: () => locale.current }));

describe('useAuth.updatePassword', () => {
  const location = { href: '' };

  beforeEach(() => {
    vi.mocked(rpgWorldApi.post).mockResolvedValue(undefined);
    vi.stubGlobal('window', { location });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('manda a senha atual e volta ao perfil levando o aviso pela URL', async () => {
    await useAuth().updatePassword('new-secret', 'old-secret');

    expect(rpgWorldApi.post).toHaveBeenCalledWith('/api/auth/update-password', {
      newPassword: 'new-secret',
      currentPassword: 'old-secret',
    });
    // The reload drops any toast: the profile reads the flag and says it changed
    expect(location.href).toBe('/settings/profile?passwordChanged=1');
  });
});

describe('useAuth.signOut', () => {
  const location = { href: '' };

  beforeEach(() => {
    vi.mocked(rpgWorldApi.post).mockResolvedValue(undefined);
    vi.stubGlobal('window', { location });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    locale.current = 'en';
  });

  it('volta ao login no endereço do idioma, sem passar por outro redirecionamento', async () => {
    locale.current = 'pt';

    await useAuth().signOut();

    expect(rpgWorldApi.post).toHaveBeenCalledWith('/api/auth/signout');
    expect(location.href).toBe('/pt/login');
  });

  it('em inglês, o login fica sem prefixo', async () => {
    await useAuth().signOut();

    expect(location.href).toBe('/login');
  });

  it('apaga o histórico de rolagens e os destinos salvos deste navegador antes de sair', async () => {
    const values = new Map([
      ['rpgworld:rolls:u1', '{}'],
      ['rpgworld:rolls:u2', '{}'],
      ['rpgworld:roll-target:u1:c1', 'p'],
      ['other', 'x'],
    ]);
    const localStorage = {
      get length() {
        return values.size;
      },
      key: (i: number) => [...values.keys()][i] ?? null,
      removeItem: (key: string) => {
        expect(location.href).toBe('');
        values.delete(key);
      },
    };
    location.href = '';
    vi.stubGlobal('window', { location, localStorage });

    await useAuth().signOut();

    expect([...values.keys()]).toEqual(['other']);
    expect(location.href).toBe('/login');
  });
});

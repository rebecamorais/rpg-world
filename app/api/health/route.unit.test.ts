import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from './route';

const databaseCheck = vi.fn();
const flagStoreCheck = vi.fn();
const createAdmin = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  connection: async () => {},
}));
vi.mock('@lib/supabase', () => ({ SupabaseFactory: { createAdmin: () => createAdmin() } }));
vi.mock('@backend/shared/infrastructure/repositories/supabase-database-probe', () => ({
  SupabaseDatabaseProbe: class {
    name = 'supabase-database';
    check = databaseCheck;
  },
}));
vi.mock('@backend/shared/infrastructure/services/maintenance-flag-store-probe', () => ({
  MaintenanceFlagStoreProbe: class {
    name = 'flag-store';
    check = flagStoreCheck;
  },
}));

describe('GET /api/health', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    createAdmin.mockReturnValue({});
    databaseCheck.mockResolvedValue(undefined);
    flagStoreCheck.mockResolvedValue(undefined);
  });

  it('responde 200 sem cache quando o banco e a flag respondem', async () => {
    const res = await GET();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('responde 503 sem detalhes quando o banco falha', async () => {
    databaseCheck.mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:54321'));

    const res = await GET();

    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toBe(JSON.stringify({ status: 'unavailable' }));
  });

  it('responde 503 sem detalhes quando o store da flag falha', async () => {
    flagStoreCheck.mockRejectedValue(new Error('Global Config item "flags" not found'));

    const res = await GET();

    expect(res.status).toBe(503);
    expect(await res.text()).toBe(JSON.stringify({ status: 'unavailable' }));
  });

  it('responde 503 sem detalhes quando falta a configuração do Supabase', async () => {
    createAdmin.mockImplementation(() => {
      throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY.');
    });

    const res = await GET();

    expect(res.status).toBe(503);
    expect(await res.text()).toBe(JSON.stringify({ status: 'unavailable' }));
  });

  it('registra no log do servidor qual sonda falhou', async () => {
    databaseCheck.mockRejectedValue(new Error('connection refused'));

    await GET();

    expect(console.error).toHaveBeenCalledWith(
      'Health check failed:',
      expect.arrayContaining([expect.objectContaining({ probe: 'supabase-database' })]),
    );
  });
});

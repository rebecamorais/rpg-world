import { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

import { SupabaseDatabaseProbe } from './supabase-database-probe';

vi.mock('server-only', () => ({}));

function fakeClient(result: { error: { message: string } | null }) {
  const limit = vi.fn().mockResolvedValue(result);
  const select = vi.fn(() => ({ limit }));
  const from = vi.fn(() => ({ select }));
  return { client: { from } as unknown as SupabaseClient, from, select, limit };
}

describe('SupabaseDatabaseProbe', () => {
  it('lê uma linha de uma tabela de verdade, só pelo cabeçalho', async () => {
    const { client, from, select, limit } = fakeClient({ error: null });

    await expect(new SupabaseDatabaseProbe(client).check()).resolves.toBeUndefined();
    expect(from).toHaveBeenCalledWith('profile');
    expect(select).toHaveBeenCalledWith('id', { head: true });
    expect(limit).toHaveBeenCalledWith(1);
  });

  it('falha quando o banco responde com erro', async () => {
    const { client } = fakeClient({ error: { message: 'connection refused' } });

    await expect(new SupabaseDatabaseProbe(client).check()).rejects.toThrow('connection refused');
  });
});

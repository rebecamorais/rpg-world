import { waitFor } from '@testing-library/react';
import { renderHookWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { rpgWorldApi } from '@client';

import { type RollTargetView, useRollTargets, useTargetChannel } from './useRollTargets';

const fake = vi.hoisted(() => {
  const channel = { on: vi.fn(() => channel), subscribe: vi.fn(() => channel) };
  const client = {
    realtime: { setAuth: vi.fn().mockResolvedValue(undefined) },
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(),
  };
  return { channel, client };
});

vi.mock('@lib/supabase-browser', () => ({ getSupabaseBrowserClient: () => fake.client }));
vi.mock('@frontend/demo/DemoContext', () => ({ useDemo: () => ({ isDemo: false }) }));
vi.mock('@client', async (original) => ({
  ...(await original<typeof import('@client')>()),
  rpgWorldApi: { get: vi.fn() },
}));

const TABLE: RollTargetView = {
  partyId: 'p1',
  name: 'Mesa',
  gm: false,
  combat: true,
  inCombat: true,
};

describe('useRollTargets', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lê os destinos do personagem na rota', async () => {
    vi.mocked(rpgWorldApi.get).mockResolvedValue([TABLE]);
    const { result } = renderHookWithProviders(() => useRollTargets('c1'));
    await waitFor(() => expect(result.current.data).toEqual([TABLE]));
    expect(rpgWorldApi.get).toHaveBeenCalledWith('/api/characters/c1/roll-targets');
  });

  // "Only me" opens no channel, so no notice says a combat started: the list is read again
  it('sem canal aberto, lê de novo a cada 30 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.mocked(rpgWorldApi.get).mockResolvedValue([]);
      renderHookWithProviders(() => useRollTargets('c1'));
      await waitFor(() => expect(rpgWorldApi.get).toHaveBeenCalledTimes(1));
      await vi.advanceTimersByTimeAsync(30_000);
      await waitFor(() => expect(rpgWorldApi.get).toHaveBeenCalledTimes(2));
    } finally {
      vi.useRealTimers();
    }
  });

  it('desligado (demo), não pede nada', () => {
    renderHookWithProviders(() => useRollTargets('c1', { enabled: false }));
    expect(rpgWorldApi.get).not.toHaveBeenCalled();
  });
});

describe('useTargetChannel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('escuta a mesa marcada enquanto ela está na lista; quando sai, o canal é removido', async () => {
    const onRoll = vi.fn();
    const { rerender, result } = renderHookWithProviders(
      ({ targets }: { targets: RollTargetView[] }) => useTargetChannel('p1', targets, onRoll),
      { initialProps: { targets: [TABLE] } },
    );
    await waitFor(() =>
      expect(fake.client.channel).toHaveBeenCalledWith('party:p1', expect.anything()),
    );
    expect(result.current.listening).toBe('p1');

    rerender({ targets: [] });
    await waitFor(() => expect(fake.client.removeChannel).toHaveBeenCalledTimes(1));
    expect(result.current.listening).toBeNull();
  });

  it('só para mim: nenhum canal', () => {
    renderHookWithProviders(() => useTargetChannel(null, [TABLE], vi.fn()));
    expect(fake.client.channel).not.toHaveBeenCalled();
  });

  it('trocar a mesa troca a assinatura', async () => {
    const other = { ...TABLE, partyId: 'p2' };
    const { rerender } = renderHookWithProviders(
      ({ partyId }: { partyId: string }) => useTargetChannel(partyId, [TABLE, other], vi.fn()),
      { initialProps: { partyId: 'p1' } },
    );
    await waitFor(() =>
      expect(fake.client.channel).toHaveBeenCalledWith('party:p1', expect.anything()),
    );
    rerender({ partyId: 'p2' });
    await waitFor(() =>
      expect(fake.client.channel).toHaveBeenCalledWith('party:p2', expect.anything()),
    );
    expect(fake.client.removeChannel).toHaveBeenCalledTimes(1);
  });
});

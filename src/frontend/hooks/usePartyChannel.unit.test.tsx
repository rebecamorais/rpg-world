import { useMutation, useQuery } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react';
import { renderHookWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { rpgWorldApi } from '@client';

import { usePartyChest } from '@frontend/hooks/useInventory';
import {
  PARTIES_QUERY_KEY,
  ROLL_TARGETS_QUERY_KEY,
  encounterQueryKey,
  partyChestQueryKey,
  partyQueryKey,
} from '@frontend/lib/query-keys';

import { usePartyChannel } from './usePartyChannel';

type StatusCallback = (status: string) => void;
type BroadcastCallback = (message?: { payload?: unknown }) => void;

// A stand-in for the Supabase channel: the test drives subscribe statuses and broadcasts
const fake = vi.hoisted(() => {
  const state = {
    status: undefined as StatusCallback | undefined,
    broadcasts: {} as Record<string, BroadcastCallback>,
    topic: '',
    options: undefined as unknown,
    fails: false,
  };
  const channel = {
    on: vi.fn((_type: string, filter: { event: string }, callback: BroadcastCallback) => {
      state.broadcasts[filter.event] = callback;
      return channel;
    }),
    subscribe: vi.fn((callback: StatusCallback) => {
      state.status = callback;
      return channel;
    }),
  };
  const client = {
    realtime: { setAuth: vi.fn().mockResolvedValue(undefined) },
    channel: vi.fn((topic: string, options: unknown) => {
      state.topic = topic;
      state.options = options;
      return channel;
    }),
    removeChannel: vi.fn(),
  };
  // `fails` stands for the client's chunk not being fetchable (offline)
  const getClient = vi.fn(() => {
    if (state.fails) throw new Error('Failed to fetch dynamically imported module');
    return client;
  });
  return { state, channel, client, getClient };
});

const demo = vi.hoisted(() => ({ isDemo: false }));
vi.mock('@lib/supabase-browser', () => ({ getSupabaseBrowserClient: fake.getClient }));
vi.mock('@frontend/demo/DemoContext', () => ({ useDemo: () => demo }));
vi.mock('@client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@client')>()),
  rpgWorldApi: { get: vi.fn() },
}));

const broadcast = (event: string) => fake.state.broadcasts[event]!();

describe('usePartyChannel', () => {
  beforeEach(() => {
    demo.isDemo = false;
    fake.client.removeChannel.mockClear();
    fake.getClient.mockClear();
    fake.state.fails = false;
    fake.client.realtime.setAuth.mockClear();
    fake.state.status = undefined;
    fake.state.broadcasts = {};
  });

  const subscribed = async () => {
    await waitFor(() => expect(fake.state.status).toBeDefined());
  };

  it('assina o tópico privado da mesa e busca de novo a cada SUBSCRIBED e a cada aviso', async () => {
    const { result, queryClient } = renderHookWithProviders(() => usePartyChannel('party-1'));
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await subscribed();

    expect(fake.state.topic).toBe('party:party-1');
    expect(fake.state.options).toEqual({ config: { private: true } });
    expect(fake.client.realtime.setAuth).toHaveBeenCalled();
    expect(result.current.live).toBe(false);

    await act(async () => fake.state.status!('SUBSCRIBED'));
    expect(result.current.live).toBe(true);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: encounterQueryKey('party-1') });

    invalidate.mockClear();
    await act(async () => broadcast('encounter'));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: encounterQueryKey('party-1') });
  });

  // The client is its own chunk (~70 kB gzipped): who has no party never fetches it
  it('sem mesa (ou na demo) não carrega o cliente do Supabase; entrar numa mesa depois assina', async () => {
    const { rerender } = renderHookWithProviders(
      ({ partyId }: { partyId: string | null }) => usePartyChannel(partyId),
      { initialProps: { partyId: null as string | null } },
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fake.getClient).not.toHaveBeenCalled();

    rerender({ partyId: 'party-9' });
    await subscribed();
    expect(fake.state.topic).toBe('party:party-9');
  });

  it('sem conseguir baixar o cliente não dá erro e tenta de novo ao voltar a conexão', async () => {
    fake.state.fails = true;
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { result } = renderHookWithProviders(() => usePartyChannel('party-1'));
    await waitFor(() => expect(fake.getClient).toHaveBeenCalled());
    expect(fake.state.status).toBeUndefined();
    expect(result.current.live).toBe(false);

    fake.state.fails = false;
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await subscribed();
    expect(fake.state.topic).toBe('party:party-1');
    vi.restoreAllMocks();
  });

  it('ouve os avisos da mesa e do baú além do combate', async () => {
    renderHookWithProviders(() => usePartyChannel('party-1'));
    await subscribed();

    expect(Object.keys(fake.state.broadcasts).sort()).toEqual(['chest', 'encounter', 'party']);
  });

  // Who is at the table and what they brought: the party tab and the party list (pending requests)
  it('o aviso "party" busca de novo a mesa e a lista de mesas, não o combate', async () => {
    const { queryClient } = renderHookWithProviders(() => usePartyChannel('party-1'));
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await subscribed();

    await act(async () => broadcast('party'));

    expect(invalidate).toHaveBeenCalledWith({ queryKey: partyQueryKey('party-1') });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PARTIES_QUERY_KEY });
    // Who may roll where changes with the link too (plan of #366, decision 9)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ROLL_TARGETS_QUERY_KEY });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: encounterQueryKey('party-1') });
  });

  // A combat that starts or ends changes where the character's roll goes (plan of #366, decision 7)
  it('o aviso "encounter" busca de novo os destinos de rolagem', async () => {
    const { queryClient } = renderHookWithProviders(() => usePartyChannel('party-1'));
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await subscribed();

    await act(async () => broadcast('encounter'));

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ROLL_TARGETS_QUERY_KEY });
  });

  it('cada SUBSCRIBED busca de novo a mesa e o baú também', async () => {
    const { queryClient } = renderHookWithProviders(() => usePartyChannel('party-1'));
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await subscribed();

    await act(async () => fake.state.status!('SUBSCRIBED'));

    expect(invalidate).toHaveBeenCalledWith({ queryKey: partyQueryKey('party-1') });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: partyChestQueryKey('party-1') });
  });

  // Removed from the table before the channel opened: no "party" broadcast will ever come
  it('canal recusado ou sem resposta: busca de novo os destinos; fechado por nós, não', async () => {
    const { result, queryClient } = renderHookWithProviders(() => usePartyChannel('party-1'));
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await subscribed();

    await act(async () => fake.state.status!('CLOSED'));
    expect(invalidate).not.toHaveBeenCalled();

    for (const status of ['CHANNEL_ERROR', 'TIMED_OUT']) {
      invalidate.mockClear();
      await act(async () => fake.state.status!(status));
      expect(invalidate).toHaveBeenCalledExactlyOnceWith({ queryKey: ROLL_TARGETS_QUERY_KEY });
      expect(result.current.live).toBe(false);
    }
  });

  // The real chest hook, so a change to its keys can't silently stop the channel from reaching it
  describe('baú', () => {
    const chest = { containers: [], items: [] };

    it('o aviso "chest" busca de novo o baú aberto', async () => {
      vi.mocked(rpgWorldApi.get).mockResolvedValue(chest);
      renderHookWithProviders(() => {
        usePartyChest('party-1');
        return usePartyChannel('party-1');
      });
      await subscribed();
      await waitFor(() => expect(rpgWorldApi.get).toHaveBeenCalledTimes(1));

      await act(async () => broadcast('chest'));

      await waitFor(() => expect(rpgWorldApi.get).toHaveBeenCalledTimes(2));
      expect(vi.mocked(rpgWorldApi.get).mock.calls[1][0]).toMatch('/api/parties/party-1/chest');
    });

    // The person's own coin change still on its way: it refetches when it lands
    it('com uma escrita do baú a caminho, o aviso espera por ela', async () => {
      vi.mocked(rpgWorldApi.get).mockResolvedValue(chest);
      const { result, queryClient } = renderHookWithProviders(() => {
        const write = useMutation({
          mutationKey: ['inventory-write', 'party-party-1', 'en'],
          mutationFn: () => new Promise(() => {}),
        });
        usePartyChannel('party-1');
        return write;
      });
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
      await subscribed();

      act(() => result.current.mutate());
      await waitFor(() => expect(result.current.isPending).toBe(true));
      await act(async () => broadcast('chest'));

      expect(invalidate).not.toHaveBeenCalled();
    });
  });

  it('live fica falso quando a conexão cai, e volta ao reassinar', async () => {
    const { result } = renderHookWithProviders(() => usePartyChannel('party-1'));
    await subscribed();

    await act(async () => fake.state.status!('SUBSCRIBED'));
    await act(async () => fake.state.status!('CHANNEL_ERROR'));
    expect(result.current.live).toBe(false);

    await act(async () => fake.state.status!('SUBSCRIBED'));
    expect(result.current.live).toBe(true);
  });

  it('remove o canal ao desmontar', async () => {
    const { unmount } = renderHookWithProviders(() => usePartyChannel('party-1'));
    await subscribed();

    unmount();

    expect(fake.client.removeChannel).toHaveBeenCalledWith(fake.channel);
  });

  // The first load can still be in flight when the channel subscribes (or a change arrives):
  // reusing that request would keep what it read before the change
  it('um aviso durante a primeira busca busca de novo, em vez de aproveitar a busca antiga', async () => {
    const queryFn = vi.fn(() => new Promise<string>(() => {}));
    renderHookWithProviders(() => {
      useQuery({ queryKey: encounterQueryKey('party-1'), queryFn });
      return usePartyChannel('party-1');
    });
    await subscribed();
    expect(queryFn).toHaveBeenCalledTimes(1);

    await act(async () => fake.state.status!('SUBSCRIBED'));

    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2));
  });

  it('na demo, não abre canal e não está ao vivo', () => {
    demo.isDemo = true;
    const getClient = vi.spyOn(fake.client, 'channel');

    const { result } = renderHookWithProviders(() => usePartyChannel('p1'));

    expect(getClient).not.toHaveBeenCalled();
    expect(fake.client.realtime.setAuth).not.toHaveBeenCalled();
    expect(result.current.live).toBe(false);
  });

  // The GM's own change still on its way: refetching now would read the database before it is
  // saved and undo it on screen; the change refetches when it finishes, bringing this one too
  it('um aviso com uma mudança do combate a caminho espera por ela, em vez de buscar já', async () => {
    const { result, queryClient } = renderHookWithProviders(() => {
      const change = useMutation({
        mutationKey: encounterQueryKey('party-1'),
        mutationFn: () => new Promise(() => {}),
      });
      usePartyChannel('party-1');
      return change;
    });
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await subscribed();

    act(() => result.current.mutate());
    await waitFor(() => expect(result.current.isPending).toBe(true));
    await act(async () => broadcast('encounter'));

    expect(invalidate).not.toHaveBeenCalled();
  });

  describe('sem conexão', () => {
    const setOnline = (online: boolean) => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
      window.dispatchEvent(new Event(online ? 'online' : 'offline'));
    };

    it('live fica falso offline mesmo com o canal ainda assinado, e busca de novo ao voltar', async () => {
      const { result, queryClient } = renderHookWithProviders(() => usePartyChannel('party-1'));
      await subscribed();
      await act(async () => fake.state.status!('SUBSCRIBED'));
      expect(result.current.live).toBe(true);
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

      act(() => setOnline(false));
      expect(result.current.live).toBe(false);
      expect(invalidate).not.toHaveBeenCalled();

      act(() => setOnline(true));
      expect(result.current.live).toBe(true);
      expect(invalidate).toHaveBeenCalledWith({ queryKey: encounterQueryKey('party-1') });
      vi.restoreAllMocks();
    });
  });
  describe('evento roll (#366)', () => {
    const roll = (rollId: string, over: Record<string, unknown> = {}) => ({
      rollId,
      actorId: 'u2',
      characterId: null,
      what: 'free:1d20',
      type: 'free',
      mode: 'normal',
      parts: [{ kind: 'dice', sign: 1, count: 1, faces: 20, rolls: [7], subtotal: 7 }],
      total: 7,
      displayTotal: 7,
      ...over,
    });

    it('o roll válido chama o callback uma vez por rollId; inválido é ignorado', async () => {
      const onRoll = vi.fn();
      renderHookWithProviders(() => usePartyChannel('party-1', { onRoll }));
      await subscribed();

      await act(async () => fake.state.broadcasts.roll!({ payload: roll('r1') }));
      await act(async () => fake.state.broadcasts.roll!({ payload: roll('r1') }));
      await act(async () => fake.state.broadcasts.roll!({ payload: { rollId: 'r2' } }));

      expect(onRoll).toHaveBeenCalledTimes(1);
      expect(onRoll).toHaveBeenCalledWith(expect.objectContaining({ rollId: 'r1', total: 7 }));
    });

    it('campos a mais do evento não chegam ao callback', async () => {
      const onRoll = vi.fn();
      renderHookWithProviders(() => usePartyChannel('party-1', { onRoll }));
      await subscribed();
      await act(async () =>
        fake.state.broadcasts.roll!({ payload: roll('r3', { warnings: [{ code: 'x' }] }) }),
      );
      expect(onRoll.mock.calls[0][0]).not.toHaveProperty('warnings');
    });

    it('trocar o callback não reabre o canal', async () => {
      const { rerender } = renderHookWithProviders(
        ({ onRoll }: { onRoll: () => void }) => usePartyChannel('party-1', { onRoll }),
        { initialProps: { onRoll: vi.fn() } },
      );
      await subscribed();
      const later = vi.fn();
      rerender({ onRoll: later });
      await act(async () => fake.state.broadcasts.roll!({ payload: roll('r4') }));
      expect(later).toHaveBeenCalledTimes(1);
      expect(fake.client.removeChannel).not.toHaveBeenCalled();
    });

    it('sem onRoll, não escuta roll', async () => {
      renderHookWithProviders(() => usePartyChannel('party-1'));
      await subscribed();
      expect(fake.state.broadcasts.roll).toBeUndefined();
    });
  });
});

import { act, waitFor } from '@testing-library/react';
import { renderHookWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useCharacterLore } from './useCharacterLore';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(async () => ({})) }));
vi.mock('@client', () => ({ rpgWorldApi: api }));
vi.mock('next/navigation', () => ({
  useParams: () => ({}),
  usePathname: () => '/system/dnd5e/character/c1/lore',
}));

describe('useCharacterLore', () => {
  beforeEach(() => vi.clearAllMocks());

  it('o save dos campos editados não tira os outros do cache', async () => {
    api.get.mockResolvedValueOnce({ age: '30', backstory: 'Born in a tavern' });
    // The refetch after the save never answers: what shows is what the save left in the cache
    api.get.mockReturnValue(new Promise(() => {}));
    const { result } = renderHookWithProviders(() => useCharacterLore('c1'));
    await waitFor(() => expect(result.current.lore).toBeDefined());

    await act(() => result.current.updateLore({ age: '31' }));

    expect(api.put).toHaveBeenCalledWith('/api/characters/c1/lore', { age: '31' });
    await waitFor(() =>
      expect(result.current.lore).toEqual({ age: '31', backstory: 'Born in a tavern' }),
    );
  });
});

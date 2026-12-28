import { act } from '@testing-library/react';
import { renderHookWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { rpgWorldApi } from '@client';

import type { CharacterSummary } from '@shared/types/character';

import { useDuplicateCharacter } from './useDuplicateCharacter';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@client')>()),
  rpgWorldApi: { post: vi.fn() },
}));

const post = vi.mocked(rpgWorldApi.post);

/** The name the copy of a sheet called `name` is asked with. */
async function copyNameOf(name: string) {
  const { result } = renderHookWithProviders(() => useDuplicateCharacter());
  await act(() =>
    result.current.mutateAsync({ id: 'char-1', name, system: 'dnd5e' } as CharacterSummary),
  );
  return (post.mock.calls[0][1] as { name: string }).name;
}

describe('useDuplicateCharacter', () => {
  beforeEach(() => {
    post.mockReset();
    post.mockResolvedValue({ id: 'char-2' });
  });

  it('a cópia leva o nome da ficha com "(copy)"', async () => {
    expect(await copyNameOf('Ada')).toBe('Ada (copy)');
    expect(post).toHaveBeenCalledWith('/api/characters/char-1/duplicate', { name: 'Ada (copy)' });
  });

  it('um nome que já ocupa o limite é cortado para o "(copy)" caber', async () => {
    const name = await copyNameOf('a'.repeat(100));

    expect(name).toBe(`${'a'.repeat(93)} (copy)`);
    expect(name).toHaveLength(100);
  });

  it('o corte não deixa espaço sobrando nem meio emoji', async () => {
    // 92 letters and an emoji of two units: cutting at 93 would keep half of it
    expect(await copyNameOf(`${'a'.repeat(91)} 🐉${'b'.repeat(6)}`)).toBe(
      `${'a'.repeat(91)} (copy)`,
    );
  });
});

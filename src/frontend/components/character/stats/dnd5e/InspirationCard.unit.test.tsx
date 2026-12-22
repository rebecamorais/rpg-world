import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { renderWithProviders } from '@tests/helpers/render';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APIError, rpgWorldApi } from '@client';

import {
  CharacterProvider,
  useCharacterActions,
  useCharacterState,
} from '@frontend/context/CharacterContext';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import { InspirationCard } from './InspirationCard';

const sheet = vi.hoisted(() => ({ readOnly: false }));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@client')>()),
  rpgWorldApi: { get: vi.fn(), put: vi.fn() },
}));
vi.mock('@frontend/hooks/useSheetSource', async (importOriginal) => {
  const real = await importOriginal<typeof import('@frontend/hooks/useSheetSource')>();
  return {
    useSheetSource: (id: string) => ({
      ...real.useSheetSource(id),
      ...(sheet.readOnly && { readOnly: true }),
    }),
  };
});

const api = vi.mocked(rpgWorldApi);

const character = (fields: Partial<DnD5eCharacter> = {}) =>
  ({ ...createDnD5eCharacter('o', 'x'), id: 'c1', ...fields }) as DnD5eCharacter;

const renderCard = (fields: Partial<DnD5eCharacter> = {}) =>
  renderWithCharacter(<InspirationCard />, character(fields));

beforeEach(() => {
  vi.clearAllMocks();
  sheet.readOnly = false;
});

describe('InspirationCard', () => {
  it.each([
    ['2014', 'Inspiration', /advantage on that roll/],
    [undefined, 'Inspiration', /advantage on that roll/],
    ['2024', 'Heroic Inspiration', /reroll it.*player character in your group who lacks it/],
  ] as const)('edição %s: nome e texto', async (edition, name, rule) => {
    renderCard({ edition });
    expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: `What is ${name}?` }));
    expect((await screen.findAllByText(rule)).length).toBeGreaterThan(0);
  });

  it('marcar salva na hora, sem passar pelo rascunho', async () => {
    const { sentNow, isDirty } = renderCard({ edition: '2024' });
    const box = screen.getByRole('checkbox', { name: 'I have it: Heroic Inspiration' });
    expect(box).not.toBeChecked();
    await userEvent.click(box);
    expect(sentNow()).toEqual({ inspiration: true });
    expect(isDirty()).toBe(false);
  });

  it('gastar (desmarcar) manda false', async () => {
    const { sentNow } = renderCard({ inspiration: true });
    await userEvent.click(screen.getByRole('checkbox', { checked: true }));
    expect(sentNow()).toEqual({ inspiration: false });
  });

  it('na ficha só de leitura mostra o estado e não deixa mudar', async () => {
    sheet.readOnly = true;
    const { saveNow } = renderCard({ inspiration: true });
    const box = screen.getByRole('checkbox');
    expect(box).toBeChecked();
    expect(box).toBeDisabled();
    // Nor does the label look like it can be tapped
    expect(box.closest('label')).not.toHaveClass('cursor-pointer');
    await userEvent.click(box);
    expect(saveNow).not.toHaveBeenCalled();
  });

  it.each([
    [true, 1],
    [false, 0],
  ])('na ficha só de leitura, com Inspiração %s, o visto é desenhado %i vez', (inspiration, n) => {
    // The browser greys a disabled box until it can't be read: the card draws its own
    sheet.readOnly = true;
    renderCard({ inspiration });
    const label = screen.getByRole('checkbox').closest('label')!;
    const checks = label.querySelectorAll('svg.lucide-check');
    expect(checks).toHaveLength(n);
    // Forced colors drop the box's fill: the check takes the system's text color there
    for (const check of checks) expect(check).toHaveClass('forced-colors:text-[CanvasText]');
  });
});

describe('InspirationCard: persistência com o CharacterProvider', () => {
  type Body = { updates: Partial<DnD5eCharacter>; revision?: number };
  const bodies = () => api.put.mock.calls.map(([, body]) => body as Body);

  /** A tiny server: the revision only moves for the saves that send it. */
  let stored: DnD5eCharacter & { revision: number };
  const answer = async (_path: string, body: unknown) => {
    const { updates, revision } = body as Body;
    stored = { ...stored, ...updates };
    if (revision !== undefined) stored.revision += 1;
    // As the API: not true is an absent key
    if (!stored.inspiration) delete stored.inspiration;
    return { revision: stored.revision };
  };

  beforeEach(() => {
    stored = { ...character({ edition: '2024', ac: 12 }), revision: 4 };
    api.get.mockImplementation(async () => stored);
    api.put.mockImplementation(answer);
  });

  async function renderSheet() {
    const context = {} as {
      actions: ReturnType<typeof useCharacterActions>;
      state: ReturnType<typeof useCharacterState>;
    };
    function Sheet() {
      context.state = useCharacterState();
      context.actions = useCharacterActions();
      return context.state.character ? <InspirationCard /> : null;
    }
    renderWithProviders(
      <CharacterProvider characterId="c1">
        <Sheet />
      </CharacterProvider>,
    );
    const box = await screen.findByRole('checkbox');
    return { context, box };
  }

  it('com rascunho pendente, marcar manda só a Inspiração e o rascunho fica', async () => {
    const { context, box } = await renderSheet();
    act(() => context.actions.update({ ac: 18 }));

    await userEvent.click(box);

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(bodies()[0]).toEqual({ updates: { inspiration: true } });
    expect(box).toBeChecked();
    expect(context.state).toMatchObject({ isDirty: true, character: { ac: 18 } });

    await act(() => context.actions.save());

    expect(bodies()[1]).toEqual({ updates: { ac: 18 }, revision: 4 });
    expect(context.state.isDirty).toBe(false);
    expect(box).toBeChecked();
  });

  it.each([
    ['marcar, desmarcar e marcar', 3, [true, true], true],
    ['marcar e desmarcar', 2, [true, false], false],
  ] as const)(
    'toques rápidos (%s): um PUT por vez e o último toque vence',
    async (_taps, count, sent, has) => {
      const finishers: (() => void)[] = [];
      api.put.mockImplementation(
        (path, body) => new Promise((resolve) => finishers.push(() => resolve(answer(path, body)))),
      );
      const { box } = await renderSheet();

      for (let tap = 0; tap < count; tap++) {
        await userEvent.click(box);
        await waitFor(() => expect(box).toHaveProperty('checked', tap % 2 === 0));
      }
      // The taps made meanwhile wait for the first answer, together
      expect(api.put).toHaveBeenCalledTimes(1);
      await act(async () => finishers[0]());
      await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2));
      await act(async () => finishers[1]());

      expect(api.put).toHaveBeenCalledTimes(2);
      expect(bodies().map((body) => body.updates.inspiration)).toEqual(sent);
      expect(box).toHaveProperty('checked', has);
      expect(stored.inspiration).toBe(has || undefined);
    },
  );

  it('se salvar falhar, a caixa volta, o rascunho fica e Tentar de novo manda o mesmo', async () => {
    api.put.mockRejectedValueOnce(new APIError('An error occurred', 500, {}));
    const { context, box } = await renderSheet();
    act(() => context.actions.update({ ac: 18 }));

    await userEvent.click(box);

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await waitFor(() => expect(box).not.toBeChecked());
    expect(context.state).toMatchObject({ isDirty: true, character: { ac: 18 } });
    const { action } = vi.mocked(toast.error).mock.calls[0][1] as unknown as {
      action: { label: string; onClick: () => void };
    };
    expect(action.label).toBe('Try again');

    await act(async () => action.onClick());

    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2));
    expect(bodies()[1]).toEqual({ updates: { inspiration: true } });
    await waitFor(() => expect(box).toBeChecked());
    expect(context.state).toMatchObject({ isDirty: true, character: { ac: 18 } });
  });
});

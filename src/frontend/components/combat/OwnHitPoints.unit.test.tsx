import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APIError, rpgWorldApi } from '@client';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import { AdjustOwnHitPoints } from './OwnHitPoints';

vi.mock('@client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@client')>()),
  rpgWorldApi: { get: vi.fn(), put: vi.fn() },
}));
vi.mock('next/navigation', () => ({ useParams: () => ({}) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const api = vi.mocked(rpgWorldApi);
const t = messages.combatStats;
const withHp = (hpCurrent: number) =>
  ({
    ...createDnD5eCharacter('o', 'Arani'),
    id: 'c1',
    hpCurrent,
    hpMax: 20,
    hpTemp: 0,
  }) as DnD5eCharacter;

const ui = (current: number) => (
  <AdjustOwnHitPoints
    partyId="p"
    characterId="c1"
    name="Arani"
    hp={{ current, max: 20, temp: 0 }}
  />
);
const openButton = () => screen.getByRole('button', { name: `${t.adjustHp} Arani` });

/** The sheet was read with 20 HP; the combat already shows the 12 another device saved. */
async function openWithOldSheet(beforeTheChange = () => {}) {
  api.get.mockResolvedValueOnce(withHp(20));
  const view = renderWithProviders(ui(20));
  await waitFor(() => expect(openButton()).toBeEnabled());
  let answer!: (sheet: DnD5eCharacter) => void;
  let fail!: (error: Error) => void;
  api.get.mockReturnValueOnce(
    new Promise((resolve, reject) => {
      answer = resolve;
      fail = reject;
    }),
  );
  beforeTheChange();
  view.rerender(ui(12));
  await userEvent.click(openButton());
  await userEvent.type(screen.getByLabelText(t.adjustHpAmount), '5');
  return { answer, fail };
}
const damage = () => screen.getByRole('button', { name: t.damage });
/** Enter at this very moment, past any disabled button. */
const submitNow = () => fireEvent.submit(damage().closest('form')!);
const saved = () => api.put.mock.calls.map(([, body]) => (body as { updates: unknown }).updates);

describe('Ajustar PV pelo combate, com a ficha guardada atrás', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.put.mockResolvedValue({ id: 'c1' });
  });

  it('o dano espera a ficha ser relida e sai dos PV novos: 12 menos 5 dá 7', async () => {
    const { answer } = await openWithOldSheet();
    expect(damage()).toBeDisabled();
    await userEvent.type(screen.getByLabelText(t.adjustHpAmount), '{Enter}');
    expect(api.put).not.toHaveBeenCalled();

    await act(async () => answer(withHp(12)));
    await userEvent.click(damage());

    await waitFor(() => expect(saved()).toEqual([expect.objectContaining({ hpCurrent: 7 })]));
  });

  it('se a releitura falha, diz isso e só aplica depois de "Tentar de novo"', async () => {
    const { fail } = await openWithOldSheet();
    await act(async () => fail(new APIError('common_error_server', 500)));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(damage()).toBeDisabled();

    api.get.mockResolvedValueOnce(withHp(12));
    await userEvent.click(screen.getByRole('button', { name: messages.common.retry }));
    await waitFor(() => expect(damage()).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // Back in the number, not lost with the button that left: Enter applies it
    expect(screen.getByLabelText(t.adjustHpAmount)).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(saved()).toEqual([expect.objectContaining({ hpCurrent: 7 })]));
  });

  it('sem conexão a leitura não sai: diz isso, não aplica, e volta com a conexão', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get');
    try {
      const { answer } = await openWithOldSheet(() => {
        online.mockReturnValue(false);
        act(() => void window.dispatchEvent(new Event('offline')));
      });
      expect(screen.getByRole('alert')).toHaveTextContent(
        messages.common.errors.common_error_offline,
      );
      expect(damage()).toBeDisabled();

      // Not even in the instant the connection is back and the read hasn't started again
      online.mockReturnValue(true);
      act(() => void window.dispatchEvent(new Event('online')));
      submitNow();
      expect(api.put).not.toHaveBeenCalled();

      await act(async () => answer(withHp(12)));
      await userEvent.click(damage());
      await waitFor(() => expect(saved()).toEqual([expect.objectContaining({ hpCurrent: 7 })]));
    } finally {
      online.mockReturnValue(true);
      act(() => void window.dispatchEvent(new Event('online')));
    }
  });

  it('se quem está atrás é o combate, a ficha relida vale e o dano é aplicado', async () => {
    const { answer } = await openWithOldSheet();
    await act(async () => answer(withHp(9)));
    await userEvent.click(damage());

    await waitFor(() => expect(saved()).toEqual([expect.objectContaining({ hpCurrent: 4 })]));
  });
});

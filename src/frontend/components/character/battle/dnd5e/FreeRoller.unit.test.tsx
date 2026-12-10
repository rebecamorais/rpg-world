import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import type { Roller } from '@frontend/components/rolls/roll-request';

import { FreeRoller } from './FreeRoller';

const t = messages.rolls;
const errors = messages.characters.actions.diceErrors;

const roller = (over: Partial<Roller> = {}): Roller => ({
  roll: vi.fn(),
  pending: null,
  mode: 'normal',
  party: null,
  ...over,
});

describe('FreeRoller', () => {
  it('um botão por dado, d4 a d100; o d20 com o modo, os outros normais', async () => {
    const r = roller({ mode: 'advantage' });
    renderWithProviders(<FreeRoller roller={r} />);
    for (const faces of [4, 6, 8, 10, 12, 100]) {
      expect(screen.getByRole('button', { name: `d${faces}, roll` })).toBeInTheDocument();
    }
    await userEvent.click(screen.getByRole('button', { name: 'd20, roll with advantage' }));
    expect(r.roll).toHaveBeenCalledWith(expect.objectContaining({ what: 'free:1d20' }));
    expect(vi.mocked(r.roll).mock.calls[0][0]).not.toHaveProperty('mode');
    await userEvent.click(screen.getByRole('button', { name: 'd6, roll' }));
    expect(r.roll).toHaveBeenLastCalledWith(
      expect.objectContaining({ what: 'free:1d6', mode: 'normal' }),
    );
  });

  it('fórmula com os apelidos do idioma: manda canônica', async () => {
    const r = roller();
    // The English texts with the Portuguese tags: only the locale changes the aliases
    render(
      <NextIntlClientProvider locale="pt" messages={messages} timeZone="UTC">
        <FreeRoller roller={r} />
      </NextIntlClientProvider>,
    );
    await userEvent.type(screen.getByLabelText(t.free.formula), '1d20 + des');
    await userEvent.keyboard('{Enter}');
    expect(r.roll).toHaveBeenCalledWith(
      expect.objectContaining({ what: 'free:1d20 + DEX', title: '1d20 + DES' }),
    );
  });

  it('erro do motor traduzido pelo código, antes de mandar', async () => {
    const r = roller();
    renderWithProviders(<FreeRoller roller={r} />);
    await userEvent.type(screen.getByLabelText(t.free.formula), '1d7');
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent(errors['bad-faces']);
    expect(r.roll).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText(t.free.formula));
    await userEvent.type(screen.getByLabelText(t.free.formula), '1d20 + XYZ');
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent(errors['unknown-tag']);
  });

  it('sem um d20, a vantagem não vale: rola normal e diz por quê', async () => {
    const r = roller({ mode: 'advantage' });
    renderWithProviders(<FreeRoller roller={r} />);
    await userEvent.type(screen.getByLabelText(t.free.formula), '2d6 + 1');
    expect(screen.getByText(t.battle.modeNeedsD20)).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(r.roll).toHaveBeenCalledWith(
      expect.objectContaining({ what: 'free:2d6 + 1', mode: 'normal' }),
    );
  });
});

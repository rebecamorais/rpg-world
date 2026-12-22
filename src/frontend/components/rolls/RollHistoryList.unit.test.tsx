import { screen } from '@testing-library/react';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';

import { RollHistoryList } from './RollHistoryList';

const t = messages.rolls.history;

const entry = (over: Partial<HistoryEntry>): HistoryEntry => ({
  id: 'r1',
  at: Date.UTC(2026, 11, 9, 12, 0),
  origin: 'own',
  local: false,
  who: { character: 'Mirela' },
  what: 'skill:stealth',
  type: 'check',
  mode: 'normal',
  parts: [],
  total: 17,
  displayTotal: 17,
  ...over,
});

const labelOf = (e: HistoryEntry) => e.what;

afterEach(() => vi.unstubAllEnvs());

describe('RollHistoryList', () => {
  it('a hora é a do aparelho, não a UTC do servidor', () => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    renderWithProviders(<RollHistoryList available labelOf={labelOf} entries={[entry({})]} />);
    // 12:00 UTC
    expect(screen.getByTestId('roll-time')).toHaveTextContent('09:00');
  });

  it('própria, da mesa com quem rolou por qual personagem, do mestre, e a local marcada', () => {
    renderWithProviders(
      <RollHistoryList
        available
        labelOf={labelOf}
        entries={[
          entry({ id: 'a' }),
          entry({
            id: 'b',
            origin: 'party',
            who: { actor: 'ana', character: 'Arani' },
            what: 'initiative',
          }),
          entry({
            id: 'c',
            origin: 'party',
            who: { actor: 'gm-user', gm: true },
            what: 'free:1d20',
          }),
          entry({ id: 'd', origin: 'party', who: {}, what: 'save:DEX' }),
          entry({ id: 'e', local: true, what: 'check:STR' }),
          entry({
            id: 'f',
            origin: 'party',
            who: { actor: 'gm-user', gm: true, character: 'Arani' },
          }),
        ]}
      />,
    );
    const rows = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(rows[0]).toContain('Mirela');
    expect(rows[1]).toContain('ana for Arani');
    expect(rows[2]).toContain(t.gm);
    expect(rows[2]).not.toContain('gm-user');
    expect(rows[5]).toContain(`${t.gm} for Arani`);
    expect(rows[3]).toContain(t.someone);
    expect(rows[4]).toContain(`Mirela · ${t.local}`);
  });

  it('vazio', () => {
    renderWithProviders(<RollHistoryList available labelOf={labelOf} entries={[]} />);
    expect(screen.getByText(t.empty)).toBeInTheDocument();
  });

  it('sem localStorage: histórico indisponível', () => {
    renderWithProviders(<RollHistoryList available={false} labelOf={labelOf} entries={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent(t.unavailable);
  });
});

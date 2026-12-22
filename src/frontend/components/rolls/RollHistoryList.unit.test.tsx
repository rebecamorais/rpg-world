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

  it('cada rolagem diz o tipo e o que o dado marcou em palavras, não só pela cor', () => {
    const marked = { natural20: false, natural1: false, critical: false };
    const { result: words } = messages.rolls;
    renderWithProviders(
      <RollHistoryList
        available
        labelOf={labelOf}
        entries={[
          entry({
            id: 'a',
            type: 'attack',
            markers: { ...marked, natural20: true, critical: true },
          }),
          entry({ id: 'b', type: 'save', markers: { ...marked, natural20: true } }),
          entry({ id: 'c', type: 'check', markers: { ...marked, natural1: true } }),
          entry({ id: 'd', type: 'damage', what: 'action:a1:healing' }),
          entry({ id: 'e', type: 'free', what: 'revealed', who: { gm: true }, origin: 'party' }),
        ]}
      />,
    );
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent(`${t.kinds.attack} · ${words.critical} · Mirela`);
    expect(rows[1]).toHaveTextContent(`${t.kinds.save} · ${words.natural20} · Mirela`);
    expect(rows[2]).toHaveTextContent(`${t.kinds.check} · ${words.natural1} · Mirela`);
    expect(rows[3]).toHaveTextContent(t.kinds.healing);
    // What a revealed roll was stays unsaid
    expect(rows[4]).not.toHaveTextContent(t.kinds.free);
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

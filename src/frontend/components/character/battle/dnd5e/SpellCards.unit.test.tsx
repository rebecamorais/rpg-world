import { screen } from '@testing-library/react';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { SpellCards } from './SpellCards';

const t = messages.rolls.battle;
const base = {
  casting: null,
  spells: [],
  ready: false,
  system: 'slots' as const,
  slots: {},
  roller: { press: vi.fn() } as never,
};

// While the class data or the list is on its way, nothing says "no spellcasting" or "no spells"
// (review of 14/12): they would flip a moment later, or stay wrong if the request failed silently
describe('SpellCards: carregando', () => {
  it('classe a caminho: diz que está lendo, não "sem conjuração"', () => {
    renderWithProviders(<SpellCards {...base} castingLoading />);
    expect(screen.getByText(t.castingLoading)).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText(t.noCasting)).not.toBeInTheDocument();
  });

  it('lista a caminho: diz que está carregando, não "nenhuma magia"', () => {
    renderWithProviders(<SpellCards {...base} />);
    expect(screen.getByText(t.spellsLoading)).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText(t.spellsEmpty)).not.toBeInTheDocument();
  });

  it('lista lida e vazia: aí sim diz que não há magias', () => {
    renderWithProviders(<SpellCards {...base} ready />);
    expect(screen.getByText(t.spellsEmpty)).toBeInTheDocument();
    expect(screen.queryByText(t.spellsLoading)).not.toBeInTheDocument();
  });
});

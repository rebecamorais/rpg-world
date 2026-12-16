import { screen } from '@testing-library/react';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import type { Spell } from '@frontend/types/spells';

import type { Spellcasting } from '@shared/systems/dnd5e/dice/spell-roll';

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

// Only the save DC set by hand: there is no attack to roll, and why depends on the class
describe('SpellCards: CD à mão, sem ataque', () => {
  const casting: Spellcasting = {
    ability: null,
    abilityFromClass: false,
    attack: null,
    dc: { total: 15, fixed: true, automatic: null },
    prepares: false,
  };
  const bolt = { id: 'dnd5e:srd-5.1:spell:fire-bolt', name: 'Fire Bolt', level: 0 } as Spell;
  const show = (over: object = {}) =>
    renderWithProviders(<SpellCards {...base} casting={casting} spells={[bolt]} ready {...over} />);

  it('com a classe lida, mostra a CD e diz por que não há ataque para rolar', () => {
    show();
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByText(t.noSpellAttack)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('com a classe a caminho, diz que está lendo, não que falta o ataque', () => {
    show({ castingLoading: true });
    expect(screen.getByText(t.castingLoading)).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText(t.noSpellAttack)).not.toBeInTheDocument();
  });

  it.each([casting, null])(
    'se a classe não pôde ser lida, diz isso e mais nada',
    (sheetCasting) => {
      show({ casting: sheetCasting, castingFailed: true });
      expect(screen.getByRole('alert')).toHaveTextContent(t.castingFailed);
      expect(screen.queryByText(t.noSpellAttack)).not.toBeInTheDocument();
      expect(screen.queryByText(t.noCasting)).not.toBeInTheDocument();
    },
  );
});

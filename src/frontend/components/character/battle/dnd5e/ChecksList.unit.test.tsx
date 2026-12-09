import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';

import { checkDisplay, rollSheetOf } from '@shared/systems/dnd5e/dice/sheet-roll';

import type { Roller } from '../roll-request';
import { ChecksList } from './ChecksList';

// The class catalog reads the content files on the server; here it only gives the Bard's rules
vi.mock('server-only', () => ({}));

// A 2014 Bard at level 2: Jack of All Trades adds half the proficiency bonus (+1) where not proficient
const bard = rollSheetOf({
  edition: '2014',
  level: 2,
  class: 'Bardo',
  attributes: { STR: 10, DEX: 14, CON: 12, INT: 10, WIS: 10, CHA: 16 },
  savingThrowProficiencies: {},
  skills: { PERFORMANCE: { isProficient: true } },
  initiative: 2,
});
const display = (what: string) => checkDisplay(bard, what, { classes: getClassCatalog() });

const roller = (over: Partial<Roller> = {}): Roller => ({
  roll: vi.fn(),
  pending: null,
  mode: 'normal',
  party: null,
  ...over,
});

const rowOf = (name: string) => screen.getByText(name).closest('li')!;

describe('ChecksList', () => {
  it('os valores de checkDisplay; a meia proficiência como (+1) +0 com a dica', () => {
    renderWithProviders(<ChecksList display={display} roller={roller()} />);
    // Performance: CHA +3, proficiency +2
    expect(rowOf('Performance')).toHaveTextContent('+5');
    // Sleight of Hand: DEX +2 and half of +2
    const sleight = rowOf('Sleight of Hand');
    expect(sleight).toHaveTextContent('(+1)+2');
    expect(within(sleight).getByText(/Jack of All Trades: half/)).toBeInTheDocument();
    // The class's saving throws (DEX and CHA) count with nothing marked on the sheet
    expect(rowOf('Dexterity save')).toHaveTextContent('+4');
    expect(rowOf('Strength save')).toHaveTextContent('+0');
  });

  it('o botão manda o what certo, com o nome da tela', async () => {
    const r = roller();
    renderWithProviders(<ChecksList display={display} roller={r} />);
    await userEvent.click(screen.getByRole('button', { name: 'Roll Sleight of Hand' }));
    expect(r.roll).toHaveBeenCalledWith(
      expect.objectContaining({ what: 'skill:sleight-of-hand', title: 'Sleight of Hand' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Roll Strength check' }));
    expect(r.roll).toHaveBeenLastCalledWith(expect.objectContaining({ what: 'check:STR' }));
  });

  it('enquanto uma rolagem espera, aquela fica ocupada e as outras esperam', () => {
    renderWithProviders(<ChecksList display={display} roller={roller({ pending: 'save:DEX' })} />);
    expect(screen.getByRole('button', { name: 'Roll Dexterity save' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Roll Stealth' })).toBeDisabled();
  });

  it('só leitura: nenhum campo editável', () => {
    renderWithProviders(<ChecksList display={display} roller={roller()} />);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryAllByRole('spinbutton')).toHaveLength(0);
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual([
      messages.rolls.battle.saves,
      messages.rolls.battle.skills,
      messages.rolls.battle.abilities,
    ]);
  });
});

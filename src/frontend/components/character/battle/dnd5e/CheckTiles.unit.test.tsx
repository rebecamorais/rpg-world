import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import type { Roller } from '@frontend/components/rolls/roll-request';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';

import { checkDisplay, rollSheetOf } from '@shared/systems/dnd5e/dice/sheet-roll';

import { CheckTiles, SaveTiles } from './CheckTiles';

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

const tile = (name: string) => screen.getByRole('button', { name });

describe('SaveTiles e CheckTiles', () => {
  it('os valores de checkDisplay; a meia proficiência como (+1) +2 com a regra no nome', () => {
    renderWithProviders(<CheckTiles display={display} roller={roller()} />);
    // Performance: CHA +3, proficiency +2
    expect(tile('Performance +5, roll')).toHaveTextContent('Performance +5');
    // Sleight of Hand: DEX +2 and half of +2
    expect(screen.getByRole('button', { name: /^Sleight of Hand/ })).toHaveAccessibleName(
      'Sleight of Hand (+1) +2 (Jack of All Trades: half your proficiency bonus, rounded down.), roll',
    );
  });

  it('as salvaguardas da classe valem sem nada marcado na ficha', () => {
    renderWithProviders(<SaveTiles display={display} roller={roller()} />);
    expect(screen.getAllByRole('button')).toHaveLength(6);
    expect(tile('Dexterity +4, Roll Dexterity save')).toBeInTheDocument();
    expect(tile('Strength +0, Roll Strength save')).toBeInTheDocument();
  });

  it('o nome do botão começa pelo texto visível e diz o modo e a mesa', () => {
    renderWithProviders(
      <SaveTiles display={display} roller={roller({ mode: 'advantage', party: 'Table A' })} />,
    );
    expect(
      tile('Dexterity +4, Roll Dexterity save with advantage for Table A'),
    ).toBeInTheDocument();
  });

  it('manda o what certo, com o nome da tela, sem fixar o modo', async () => {
    const r = roller();
    renderWithProviders(<CheckTiles display={display} roller={r} />);
    await userEvent.click(screen.getByRole('button', { name: /^Sleight of Hand/ }));
    expect(r.roll).toHaveBeenCalledWith({
      what: 'skill:sleight-of-hand',
      title: 'Sleight of Hand',
    });
    await userEvent.click(screen.getByRole('button', { name: /Roll Strength check/ }));
    expect(r.roll).toHaveBeenLastCalledWith({ what: 'check:STR', title: 'Strength check' });
  });

  it('a rolagem no ar fica marcada no botão dela', () => {
    renderWithProviders(<SaveTiles display={display} roller={roller({ pending: 'save:DEX' })} />);
    expect(screen.getByRole('button', { name: /^Dexterity/ })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: /^Strength/ })).not.toHaveAttribute('aria-busy');
  });
});

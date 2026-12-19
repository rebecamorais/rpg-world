import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import CharacterHeader from '../../CharacterHeader';

const sheet = vi.hoisted(() => ({ readOnly: false }));
vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'c1' }) }));
vi.mock('@frontend/hooks/useSheetSource', () => ({
  useSheetSource: () => ({ readOnly: sheet.readOnly }),
}));

const open = (fields: Partial<DnD5eCharacter>) =>
  renderWithCharacter(<CharacterHeader />, {
    ...createDnD5eCharacter('owner', 'Arani'),
    id: 'c1',
    ...fields,
  });
const apart: Partial<DnD5eCharacter> = {
  class: 'Rogue 3 / Wizard 5',
  level: 8,
  classLevels: [
    { classId: 'rogue', level: 3 },
    { classId: 'wizard', level: 5 },
  ],
};

beforeEach(() => {
  sheet.readOnly = false;
});

describe('níveis por classe', () => {
  it('uma classe só: nada muda na ficha', () => {
    open({ class: 'rogue', level: 5 });
    expect(screen.queryByText('More than one class')).not.toBeInTheDocument();
    expect(screen.getByText('Rogue 5')).toBeInTheDocument();
  });

  it('duas classes no texto: diz como conta hoje e sugere os números escritos', async () => {
    const user = userEvent.setup();
    open({ class: 'Ladino 3/Mago 5', level: 8 });
    expect(
      screen.getByText('Class features count as if all 8 levels were Rogue.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Separate levels' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByLabelText('Level in Rogue')).toHaveValue('3');
    expect(dialog.getByLabelText('Level in Wizard')).toHaveValue('5');
    expect(dialog.getByText('Total level: 8')).toBeInTheDocument();

    await user.type(dialog.getByLabelText('Wizard subclass'), 'Evocation');
    await user.click(dialog.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Rogue 3 / Wizard 5 · Level 8')).toBeInTheDocument();
    expect(screen.queryByText('More than one class')).not.toBeInTheDocument();
  });

  it('avisa o atributo que falta e deixa aplicar mesmo assim', async () => {
    const user = userEvent.setup();
    const attributes = { STR: 10, DEX: 14, CON: 10, INT: 10, WIS: 10, CHA: 10 };
    open({ class: 'Ladino/Mago', level: 4, attributes });
    await user.click(screen.getByRole('button', { name: 'Separate levels' }));
    expect(
      screen.getByText(/^By the rules, Wizard in a multiclass asks for Intelligence 13/),
    ).toBeVisible();
    expect(screen.queryByText(/Rogue in a multiclass asks/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeEnabled();
  });

  it('sem a classe escolhida, ou com uma só, não aplica e diz por quê', async () => {
    const user = userEvent.setup();
    open({ class: 'Ladino/Mago', level: 4 });
    await user.click(screen.getByRole('button', { name: 'Separate levels' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Add class' }));
    expect(dialog.getByText('Choose the class in every row.')).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Apply' })).toBeDisabled();

    await user.click(dialog.getByRole('button', { name: 'Remove Class 3' }));
    await user.click(dialog.getByRole('button', { name: 'Remove Wizard' }));
    expect(dialog.getByText('With a single class, use “Join levels”.')).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Apply' })).toBeDisabled();
  });

  it('separados, o nível vem das classes; juntar volta ao nível único', async () => {
    const user = userEvent.setup();
    const { draft } = open({
      ...apart,
      subclass: 'Old one',
      classLevels: [
        { classId: 'rogue', level: 3, subclass: 'Thief' },
        { classId: 'wizard', level: 5 },
      ],
    });
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.queryByLabelText('Level')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit levels' }));
    await user.click(screen.getByRole('button', { name: 'Join levels' }));
    expect(await screen.findByLabelText('Level')).toHaveValue('8');
    expect(screen.getByText('More than one class')).toBeInTheDocument();
    expect(draft()).toMatchObject({ level: 8, subclass: 'Thief', classLevels: undefined });
  });

  it('se a soma e o nível não batem, a ficha pede de qual classe é a diferença', () => {
    open({ ...apart, level: 9 });
    expect(screen.getByText(/^The classes add up to 8, and the sheet is at level 9/)).toBeVisible();
  });

  it('só leitura: mostra todas as classes, sem convite', async () => {
    sheet.readOnly = true;
    open(apart);
    expect(screen.queryByRole('button', { name: /levels/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('Rogue 3 / Wizard 5')).toBeInTheDocument();
  });
});

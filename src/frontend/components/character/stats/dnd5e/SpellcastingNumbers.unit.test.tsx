import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { characterChanges } from '@frontend/lib/character-changes';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import { SpellcastingNumbers } from './SpellcastingNumbers';

const loaded = vi.hoisted(() => ({ content: null as unknown, loading: false, failed: false }));
vi.mock('@frontend/hooks/useClassResources', async () => ({
  ...(await import('@tests/helpers/class-hooks')).classHooks(() => loaded),
}));

const classContent = (classId: string, spellcasting?: object) => ({
  classId,
  edition: '2014',
  hitDie: 6,
  proficiencies: {
    savingThrows: [],
    armor: [],
    weapons: [],
    tools: [],
    skills: { count: 2, from: [] },
  },
  resources: [],
  features: [],
  ...(spellcasting && { spellcasting }),
});

const wizard = {
  ...createDnD5eCharacter('owner', 'Mira', {}),
  id: 'c1',
  class: 'wizard',
  edition: '2014',
  level: 5,
  attributes: { STR: 8, DEX: 14, CON: 12, INT: 16, WIS: 10, CHA: 10 },
} as DnD5eCharacter;

const show = (over: Partial<DnD5eCharacter> = {}) => {
  const character = { ...wizard, ...over };
  const result = renderWithCharacter(<SpellcastingNumbers />, character);
  return { ...result, sent: () => characterChanges(character, result.draft()) };
};
const attack = () => screen.getByRole('textbox', { name: 'Spell attack' });
const dc = () => screen.getByRole('textbox', { name: 'Save DC' });

describe('SpellcastingNumbers', () => {
  beforeEach(() => {
    loaded.loading = false;
    loaded.failed = false;
    loaded.content = classContent('wizard', { ability: 'INT', progression: 'full' });
  });

  it('computes both numbers and says they are automatic, with nothing to undo', () => {
    show();

    expect(attack()).toHaveValue('+6');
    expect(dc()).toHaveValue('14');
    expect(screen.getAllByText('Automatic')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Use automatic/ })).not.toBeInTheDocument();
  });

  it('typing a number makes only that one manual', async () => {
    const { sent } = show();

    await userEvent.clear(attack());
    await userEvent.type(attack(), '9');

    expect(sent()).toEqual({ spellAttackBonus: 9 });
    expect(screen.getByText('Manual')).toBeInTheDocument();
    expect(screen.getByText('Automatic')).toBeInTheDocument();
  });

  it('going back to automatic clears only the manual number, and the focus stays on its card', async () => {
    const { sent } = show({ spellAttackBonus: 9, spellSaveDc: 17 });

    await userEvent.click(screen.getByRole('button', { name: 'Use automatic (+6): Spell attack' }));

    // `null`, since a key left out means "keep what is saved"
    expect(sent()).toEqual({ spellAttackBonus: null });
    expect(attack()).toHaveValue('+6');
    expect(screen.getByRole('group', { name: 'Spell attack' })).toHaveFocus();
    expect(dc()).toHaveValue('17');
  });

  it('follows the sheet while it is automatic: a new level changes the number', () => {
    show({ level: 9 });

    expect(attack()).toHaveValue('+7');
  });

  it('shows nothing on a sheet that does not cast, nor while the class is loading', () => {
    loaded.content = classContent('fighter');
    const { unmount } = show({ class: 'fighter' });
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    unmount();

    loaded.loading = true;
    show({ spellAttackBonus: 3 });
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('half-typed text does not outlive the manual number, even when both are the same', async () => {
    show({ spellAttackBonus: 6 });
    await userEvent.clear(attack());

    await userEvent.click(screen.getByRole('button', { name: /^Use automatic/ }));

    expect(attack()).toHaveValue('+6');
    expect(attack()).not.toHaveAttribute('aria-invalid');
  });

  it('a manual number without an automatic one can be removed, and the group stays', async () => {
    loaded.content = classContent('fighter');
    const { sent } = show({ class: 'fighter', spellAttackBonus: 7 });
    expect(screen.queryByRole('textbox', { name: 'Save DC' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Remove: Spell attack' }));

    expect(sent()).toEqual({ spellAttackBonus: null });
    expect(screen.getByRole('group', { name: 'Spell attack' })).toHaveFocus();
    expect(screen.getAllByText('No number')).toHaveLength(2);
  });

  it('two classes in the class field: no automatic number, and both can be set by hand', async () => {
    const { sent } = show({
      class: 'Wizard / Cleric',
      spellSlots: { '1': { max: 4, used: 0 } },
    });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Set by hand: Save DC' }));
    expect(dc()).toHaveFocus();
    await userEvent.keyboard('15');

    expect(sent()).toEqual({ spellSaveDc: 15 });
  });

  it('"Set by hand" writes nothing until a number is typed, and leaving it empty gives up', async () => {
    const { sent } = show({
      class: 'Wizard / Cleric',
      spellSlots: { '1': { max: 4, used: 0 } },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Set by hand: Save DC' }));
    expect(dc()).toHaveValue('');
    expect(sent()).toEqual({});

    await userEvent.tab();
    expect(sent()).toEqual({});
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Set by hand: Save DC' })).toBeInTheDocument();
  });

  it('"Set by hand" with something that is not a number keeps the field and says what is wrong', async () => {
    const { sent } = show({
      class: 'Wizard / Cleric',
      spellSlots: { '1': { max: 4, used: 0 } },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Set by hand: Save DC' }));
    await userEvent.keyboard('abc');
    await userEvent.tab();

    expect(dc()).toHaveValue('abc');
    expect(dc()).toBeInvalid();
    expect(sent()).toEqual({});
  });

  it('typing the same number as the automatic one makes it manual', async () => {
    const { sent } = show();

    await userEvent.clear(attack());
    await userEvent.type(attack(), '6');

    expect(sent()).toEqual({ spellAttackBonus: 6 });
    expect(screen.getByText('Manual')).toBeInTheDocument();
  });

  it.each([0, -2])('a manual %i is a number like any other', (value) => {
    show({ spellAttackBonus: value });
    expect(attack()).toHaveValue(value === 0 ? '+0' : '-2');
    expect(screen.getByRole('button', { name: /^Use automatic/ })).toBeInTheDocument();
  });

  it('says nothing when the class could not be read: the server still computes the numbers', () => {
    loaded.failed = true;
    loaded.content = null;
    show({ spellSlots: { '1': { max: 4, used: 0 } } });
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  // On Status it is the first heading under the page's h1, beside the other sections' h2
  it('is a section heading, at the same level as the other Status sections', () => {
    show();

    expect(screen.getByRole('group', { name: 'Spellcasting' })).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'Spellcasting' })).toBeVisible();
  });
});

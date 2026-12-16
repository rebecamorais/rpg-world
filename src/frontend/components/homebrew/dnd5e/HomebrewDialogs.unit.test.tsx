import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import { Dialog } from '@frontend/components/ui/dialog';
import type { Spell } from '@frontend/types/spells';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import { HomebrewItemDialog } from './HomebrewItemDialog';
import { HomebrewSpellDialog } from './HomebrewSpellDialog';

// Editing an entry whose saved data is damaged: the form only shows what could be read, so it
// says that saving replaces the saved data (review of 14/12: it used to overwrite silently)

const spell = (invalid: boolean): Spell => ({
  id: 'dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000001',
  name: 'Moonlit Bolt',
  level: 0,
  school: 'evocation',
  castingTime: 'action',
  edition: '2024',
  homebrew: {
    updatedAt: '2026-12-14T00:00:00Z',
    archived: false,
    ...(invalid && { invalid: true }),
  },
});

const item = (invalid: boolean) =>
  ({
    id: 'dnd5e:homebrew:item:00000000-0000-4000-8000-000000000002',
    name: 'Moonblade',
    edition: '2024',
    category: 'gear',
    weight: null,
    properties: [],
    homebrew: {
      updatedAt: '2026-12-14T00:00:00Z',
      archived: false,
      ...(invalid && { invalid: true }),
    },
  }) as unknown as ItemDto;

const props = { saving: false, serverError: null, onSave: vi.fn(), onCancel: vi.fn() };

describe('editar homebrew com dado estragado', () => {
  it.each([true, false])('magia (estragada: %s)', (invalid) => {
    renderWithProviders(
      <Dialog open>
        <HomebrewSpellDialog spell={spell(invalid)} {...props} />
      </Dialog>,
    );
    const warning = screen.queryByText(messages.homebrew.invalidEdit);
    if (invalid) expect(warning).toBeInTheDocument();
    else expect(warning).not.toBeInTheDocument();
  });

  it('magia com o nível estragado: não vira truque ao salvar, pede o nível', async () => {
    const onSave = vi.fn();
    const broken = spell(true);
    renderWithProviders(
      <Dialog open>
        <HomebrewSpellDialog
          {...props}
          spell={{
            ...broken,
            description: 'Text',
            rangeUnit: 'self',
            homebrew: { ...broken.homebrew!, levelUnknown: true },
          }}
          onSave={onSave}
        />
      </Dialog>,
    );
    const form = messages.homebrew.spellForm;
    const level = screen.getByRole('combobox', { name: form.level });
    expect(level).toHaveTextContent(form.levelChoose);

    await userEvent.click(screen.getByRole('button', { name: messages.homebrew.form.saveChanges }));
    expect(onSave).not.toHaveBeenCalled();
    expect(level).toBeInvalid();
    expect(level).toHaveAccessibleDescription(form.errors.level);

    await userEvent.click(level);
    await userEvent.click(screen.getByRole('option', { name: 'Level 3' }));
    await userEvent.click(screen.getByRole('button', { name: messages.homebrew.form.saveChanges }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ level: 3 }));
  });

  it.each([true, false])('item (estragado: %s)', (invalid) => {
    renderWithProviders(
      <Dialog open>
        <HomebrewItemDialog item={item(invalid)} {...props} />
      </Dialog>,
    );
    const warning = screen.queryByText(messages.homebrew.invalidEdit);
    if (invalid) expect(warning).toBeInTheDocument();
    else expect(warning).not.toBeInTheDocument();
  });
});

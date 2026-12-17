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

describe('armadura e escudo no formulário de item', () => {
  const form = messages.homebrew.form;
  const open = (edited: ItemDto | null = null, onSave = vi.fn()) => {
    renderWithProviders(
      <Dialog open>
        <HomebrewItemDialog {...props} item={edited} onSave={onSave} />
      </Dialog>,
    );
    return onSave;
  };
  const choose = async (field: string, option: string) => {
    await userEvent.click(screen.getByRole('combobox', { name: field }));
    await userEvent.click(screen.getByRole('option', { name: option }));
  };
  const save = (label = form.create) =>
    userEvent.click(screen.getByRole('button', { name: label }));

  it('mostra só os campos da categoria escolhida', async () => {
    open();
    expect(screen.getByLabelText(form.damage)).toBeInTheDocument();
    expect(screen.queryByLabelText(form.armorAc)).not.toBeInTheDocument();

    await choose(form.category, form.categories.armor);
    expect(screen.queryByLabelText(form.damage)).not.toBeInTheDocument();
    for (const label of [form.armorAc, form.magicBonus, form.strength, form.stealthDisadvantage])
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: form.armorType })).toHaveAccessibleDescription(
      form.armorTypeHint,
    );

    await choose(form.category, form.categories.shield);
    expect(screen.getByLabelText(form.shieldBonus)).toHaveValue('2');
    expect(screen.getByLabelText(form.magicBonus)).toBeInTheDocument();
    for (const label of [form.armorAc, form.strength, form.stealthDisadvantage])
      expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
  });

  it('salva a armadura só com os campos dela, e o que fica vazio não vai', async () => {
    const onSave = open();
    await userEvent.type(screen.getByLabelText(form.name), 'Star mail');
    await choose(form.category, form.categories.armor);
    await choose(form.armorType, form.armorTypes.medium);
    await userEvent.clear(screen.getByLabelText(form.armorAc));
    await userEvent.type(screen.getByLabelText(form.armorAc), '14');
    await userEvent.type(screen.getByLabelText(form.magicBonus), '1');
    await userEvent.click(screen.getByLabelText(form.stealthDisadvantage));
    await save();
    expect(onSave).toHaveBeenCalledWith({
      name: 'Star mail',
      edition: '2024',
      category: 'armor',
      armor: { type: 'medium', ac: 14, magicBonus: 1, stealthDisadvantage: true },
    });
  });

  it('número fora da faixa: o campo diz o que vale, e nada é salvo', async () => {
    const onSave = open();
    await userEvent.type(screen.getByLabelText(form.name), 'Buckler');
    await choose(form.category, form.categories.shield);
    const bonus = screen.getByLabelText(form.shieldBonus);
    await userEvent.clear(bonus);
    await userEvent.type(bonus, '0');
    await userEvent.type(screen.getByLabelText(form.magicBonus), 'x');
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(bonus).toBeInvalid();
    expect(bonus).toHaveAccessibleDescription(`${form.shieldBonusHint} ${form.errors.shieldBonus}`);
    expect(bonus).toHaveFocus();
    expect(screen.getByLabelText(form.magicBonus)).toHaveAccessibleDescription(
      `${form.magicBonusHint} ${form.errors.magicBonus}`,
    );
  });

  const saved = (fields: Partial<ItemDto>) =>
    ({
      ...item(false),
      key: 'dnd5e:homebrew:item:00000000-0000-4000-8000-000000000002',
      category: 'armor',
      ac: 16,
      armorType: 'heavy',
      strength: 13,
      stealthDisadvantage: true,
      acBonus: { value: 1 },
      ...fields,
    }) as ItemDto;

  it('editar uma armadura abre com os números dela, e ela só vira escudo', async () => {
    const onSave = open(saved({}));
    expect(screen.getByLabelText(form.armorAc)).toHaveValue('16');
    expect(screen.getByLabelText(form.magicBonus)).toHaveValue('1');
    expect(screen.getByLabelText(form.strength)).toHaveValue('13');
    expect(screen.getByLabelText(form.stealthDisadvantage)).toBeChecked();
    await userEvent.click(screen.getByRole('combobox', { name: form.category }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      form.categories.armor,
      form.categories.shield,
    ]);
    await userEvent.click(screen.getByRole('option', { name: form.categories.armor }));
    await save(form.saveChanges);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        armor: { type: 'heavy', ac: 16, magicBonus: 1, strength: 13, stealthDisadvantage: true },
      }),
    );
  });

  it('armadura estragada: o que não dá para ler fica vazio e é pedido, nunca inventado', async () => {
    const onSave = open(
      saved({
        ac: null,
        homebrew: { updatedAt: '', archived: false, invalid: true },
        armorType: undefined,
      }),
    );
    expect(screen.getByLabelText(form.armorAc)).toHaveValue('');
    const type = screen.getByRole('combobox', { name: form.armorType });
    expect(type).toHaveTextContent(form.armorTypeChoose);
    await save(form.saveChanges);
    expect(onSave).not.toHaveBeenCalled();
    expect(type).toBeInvalid();
    expect(screen.getByLabelText(form.armorAc)).toBeInvalid();
  });
});

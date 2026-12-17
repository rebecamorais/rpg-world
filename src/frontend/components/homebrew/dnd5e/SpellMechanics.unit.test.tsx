import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderHookWithProviders, renderWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Dialog } from '@frontend/components/ui/dialog';
import type { Spell } from '@frontend/types/spells';

import { HomebrewSpellDialog } from './HomebrewSpellDialog';
import { useMechanicsSummary } from './useMechanicsSummary';

const form = messages.homebrew.spellForm;
const t = form.mechanics;
const onSave = vi.fn();
beforeEach(() => onSave.mockReset());

const FIREBALL: Spell['mechanics'] = {
  save: { ability: 'DEX', onSuccess: 'half' },
  effects: [
    {
      kind: 'damage',
      damageType: 'fire',
      formula: '8d6',
      scaling: { by: 'slot', every: 1, add: '1d6' },
    },
  ],
};
const spell = (changes: Partial<Spell> = {}): Spell => ({
  id: 'dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000001',
  name: 'Moonlit Bolt',
  level: 3,
  school: 'evocation',
  castingTime: 'action',
  rangeUnit: 'self',
  edition: '2024',
  description: 'It deals 9d12 acid damage.',
  homebrew: { updatedAt: 'v1', archived: false },
  ...changes,
});

const props = { saving: false, serverError: null, onSave, onCancel: vi.fn() };
const open = (edited: Spell | null, more = {}) =>
  renderWithProviders(
    <Dialog open>
      <HomebrewSpellDialog spell={edited} {...props} {...more} />
    </Dialog>,
  );
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const choose = async (label: string, option: string, inside = screen.getByRole('dialog')) => {
  await userEvent.click(within(inside).getByRole('combobox', { name: label }));
  await userEvent.click(screen.getByRole('option', { name: option }));
};
const submit = () => press(messages.homebrew.form.saveChanges);
const saved = () => onSave.mock.calls.at(-1)?.[0];

describe('mecânica no formulário de magia', () => {
  it('fechada por padrão; sem ela, salvar diz que não há, e nada vem da descrição', async () => {
    open(spell());
    expect(screen.queryByLabelText(t.dice)).not.toBeInTheDocument();
    await press(t.add);
    expect(screen.getByRole('combobox', { name: t.attackOrSave })).toHaveFocus();
    expect(screen.queryByLabelText(t.dice)).not.toBeInTheDocument();
    await press(t.addLine.damage);
    expect(screen.getByLabelText(t.dice)).toHaveFocus();
    expect(screen.getByLabelText(t.dice)).toHaveValue('');
    expect(screen.getByRole('combobox', { name: t.type })).toHaveTextContent(t.choose);
    await press(t.removeAll);
    await submit();
    expect(saved()).toMatchObject({ mechanics: null });
  });

  it('salvaguarda com dano que cresce, só com o que foi escolhido', async () => {
    open(spell());
    await press(t.add);
    await choose(t.attackOrSave, t.gates.save);
    await choose(t.ability, 'Dexterity');
    await choose(t.onSuccess, t.successes.half);
    await press(t.addLine.damage);
    await userEvent.type(screen.getByLabelText(t.dice), '8d6');
    await choose(t.type, 'Fire');
    await choose(t.growthLabel, t.growthModes.slot1);
    await userEvent.type(screen.getByLabelText(t.addPer.slot1), '1d6');
    await submit();
    expect(saved().mechanics).toEqual(FIREBALL);
  });

  it('truque: ataque, modificador e os três níveis do personagem', async () => {
    open(spell({ level: 0, damageType: 'cold' }));
    await press(t.add);
    await choose(t.attackOrSave, t.gates.ranged);
    await press(t.addLine.damage);
    await userEvent.type(screen.getByLabelText(t.dice), '1d10');
    await userEvent.click(screen.getByLabelText(t.addAbility));
    await choose(t.growthLabel, t.growthModes.character);
    for (const [level, dice] of [
      ['5', '2d10'],
      ['11', '3d10'],
      ['17', '4d10'],
    ]) {
      await userEvent.type(screen.getByLabelText(`Level ${level}`), dice);
    }
    await submit();
    expect(saved().mechanics).toEqual({
      attack: 'ranged',
      effects: [
        {
          kind: 'damage',
          // Where the card's own damage type was already chosen
          damageType: 'cold',
          formula: '1d10',
          addAbility: true,
          scaling: { by: 'character', at: { '5': '2d10', '11': '3d10', '17': '4d10' } },
        },
      ],
    });
  });

  it('os erros dizem o que fazer, no campo, e o foco vai ao primeiro', async () => {
    open(spell());
    await press(t.add);
    await submit();
    const gate = screen.getByRole('combobox', { name: t.attackOrSave });
    expect(gate).toHaveFocus();
    expect(gate).toHaveAccessibleDescription(t.errors.empty);

    await press(t.addLine.healing);
    const dice = screen.getByLabelText(t.dice);
    await userEvent.type(dice, '2d8 + WIS');
    expect(dice).toBeInvalid();
    expect(dice).toHaveAccessibleDescription(expect.stringContaining(t.errors.formula.words));
    await userEvent.clear(dice);
    await userEvent.type(dice, '2d8');
    expect(dice).toBeValid();
    expect(onSave).not.toHaveBeenCalled();
    await submit();
    expect(saved().mechanics).toEqual({ effects: [{ kind: 'healing', formula: '2d8' }] });
  });

  it('vira truque: diz na hora, não perde nada, e não salva até a pessoa acertar', async () => {
    open(spell({ mechanics: FIREBALL }));
    await choose(form.level, 'Cantrip');
    expect(screen.getByText(t.misfitNotice)).toBeInTheDocument();
    const growth = screen.getByRole('combobox', { name: t.growthLabel });
    expect(growth).toHaveTextContent(t.growthModes.slot1);
    expect(growth).toHaveAccessibleDescription(t.errors.slotOnCantrip);
    expect(screen.getByLabelText(t.addPer.slot1)).toHaveValue('1d6');
    await submit();
    expect(onSave).not.toHaveBeenCalled();
    expect(growth).toHaveFocus();

    // Back to a levelled spell: as it was
    await choose(form.level, 'Level 4');
    expect(screen.queryByText(t.misfitNotice)).not.toBeInTheDocument();
    await submit();
    expect(saved()).toMatchObject({ level: 4, mechanics: FIREBALL });

    await choose(form.level, 'Cantrip');
    await choose(t.growthLabel, t.growthModes.none);
    await submit();
    expect(saved().mechanics.effects[0]).not.toHaveProperty('scaling');
  });

  it('entrada estragada: abre com o que deu para ler e diz que o resto sai ao salvar', async () => {
    const homebrew = {
      updatedAt: 'v1',
      archived: false,
      invalid: true as const,
      salvagedMechanics: FIREBALL,
      mechanicsLost: true as const,
    };
    open(spell({ homebrew }));
    expect(screen.getByText(t.lost)).toBeInTheDocument();
    expect(screen.getByLabelText(t.dice)).toHaveValue('8d6');
    await submit();
    expect(saved().mechanics).toEqual(FIREBALL);
  });

  it('o que o formulário não mostra é dito e volta como veio', async () => {
    const mechanics = { ...FIREBALL!, repeats: true as const, partial: ['later-effect' as const] };
    open(spell({ mechanics }));
    expect(screen.getByText(new RegExp(t.keptRepeats))).toHaveTextContent(t.keptPartial);
    const dice = screen.getByLabelText(t.dice);
    await userEvent.clear(dice);
    await userEvent.type(dice, '9d6');
    await submit();
    expect(saved().mechanics).toEqual({
      ...mechanics,
      effects: [{ ...mechanics.effects[0], formula: '9d6' }],
    });
  });

  it('remover avisa, dá para trazer de volta, e só vale ao salvar', async () => {
    open(spell({ mechanics: FIREBALL }));
    const section = screen.getByRole('group', { name: t.title });
    const live = within(section).getByRole('status');
    expect(live).toBeEmptyDOMElement();
    await press(t.removeAll);
    // The same region, now saying it: a screen reader reads a change, not a new region
    expect(live).toHaveTextContent(t.removed);
    expect(screen.getByRole('button', { name: t.bringBack })).toHaveFocus();
    await press(t.bringBack);
    await submit();
    expect(saved().mechanics).toEqual(FIREBALL);
    await press(t.removeAll);
    await submit();
    expect(saved()).toHaveProperty('mechanics', null);
  });

  it('várias linhas têm número, remover uma tira só ela, e param em quatro', async () => {
    open(spell({ mechanics: FIREBALL }));
    for (let i = 0; i < 3; i++) await press(t.addLine.healing);
    expect(screen.getByRole('button', { name: t.addLine.damage })).toBeDisabled();
    expect(screen.getByText('Up to 4 lines per spell.')).toBeInTheDocument();
    const second = screen.getByRole('group', { name: '2. Healing' });
    await userEvent.type(within(second).getByLabelText(t.dice), '1d4');
    await press('Remove 4. Healing');
    await press('Remove 3. Healing');
    await press('Remove 1. Damage');
    expect(screen.getByLabelText(t.dice)).toHaveValue('1d4');
  });

  it('vários dardos: quantos, e quantos a mais', async () => {
    open(spell({ mechanics: FIREBALL }));
    await userEvent.click(screen.getByLabelText(t.projectiles));
    const darts = screen.getByRole('group', { name: t.projectilesTitle });
    await userEvent.type(within(darts).getByLabelText(t.count), '3');
    await choose(t.growthLabel, t.growthModes.slot1, darts);
    await userEvent.type(within(darts).getByLabelText(t.addPer.slot1), '1');
    await submit();
    expect(saved().mechanics).toMatchObject({
      projectiles: { count: 3, scaling: { by: 'slot', every: 1, add: 1 } },
    });
  });

  it('o conflito diz o que mudou na mecânica, e carregar a versão salva a traz', async () => {
    const latest = spell({
      mechanics: { ...FIREBALL!, save: { ability: 'CON', onSuccess: 'half' } },
      homebrew: { updatedAt: 'v2', archived: false },
    });
    open(spell({ mechanics: FIREBALL }), { conflict: { kind: 'changed', latest } });
    expect(screen.getByText('Changed meanwhile: Attack or save.')).toBeInTheDocument();
    await press(messages.homebrew.conflict.loadLatest);
    expect(screen.getByRole('combobox', { name: t.ability })).toHaveTextContent('Constitution');
  });

  it('o conflito diz quando a outra edição removeu a mecânica', () => {
    open(spell({ mechanics: FIREBALL }), { conflict: { kind: 'changed', latest: spell() } });
    expect(
      screen.getByText('Changed meanwhile: Attack or save, Damage and healing.'),
    ).toBeInTheDocument();
  });
});

describe('resumo da mecânica', () => {
  const summary = (edited: Spell) =>
    renderHookWithProviders(() => useMechanicsSummary()).result.current(edited);

  it('ataque ou salvaguarda, dados e crescimento, em poucas palavras', () => {
    expect(summary(spell({ mechanics: FIREBALL }))).toEqual([
      'Dexterity save, half on a success',
      'Fire damage: 8d6 (+1d6 per slot level above 3)',
    ]);
    expect(
      summary(
        spell({
          level: 0,
          mechanics: {
            attack: 'ranged',
            projectiles: {
              count: 1,
              scaling: { by: 'character', at: { '5': 2, '11': 3, '17': 4 } },
            },
            effects: [
              { kind: 'damage', damageType: 'force', formula: '1d10' },
              { kind: 'healing', formula: '1d4', addAbility: true },
            ],
            repeats: true,
            partial: ['later-effect'],
          },
        }),
      ),
    ).toEqual([
      'Ranged spell attack',
      '1 projectile (2 at level 5, 3 at 11, 4 at 17)',
      'Force damage: 1d10',
      'Healing: 1d4 + ability modifier',
      'Repeats on later turns',
      'More damage or healing in the description',
    ]);
  });

  it('nada sem mecânica, nem com os dados salvos estragados', () => {
    expect(summary(spell())).toEqual([]);
    const homebrew = { updatedAt: 'v1', archived: false, invalid: true as const };
    expect(summary(spell({ mechanics: FIREBALL, homebrew }))).toEqual([]);
  });
});

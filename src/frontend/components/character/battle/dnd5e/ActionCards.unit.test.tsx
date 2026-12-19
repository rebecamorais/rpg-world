import { act, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import type { Roller } from '@frontend/components/rolls/roll-request';
import { useCriticalMarks } from '@frontend/components/rolls/useCriticalMarks';

import { type SheetAction, actionsOnSheet } from '@shared/systems/dnd5e/actions/action-lifecycle';
import type { WeaponItem } from '@shared/systems/dnd5e/actions/generated-actions';
import type { SavedAction } from '@shared/systems/dnd5e/actions/saved-actions';

import { ActionCards, type DamageLine } from './ActionCards';

const t = messages.rolls.battle;

const DAGGER = 'dnd5e:srd-5.1:item:dagger';
const MACE = 'dnd5e:srd-5.1:item:mace';
const SUN_BLADE = 'dnd5e:srd-5.1:item:sun-blade';
const items: Record<string, WeaponItem & { name: string }> = {
  [DAGGER]: {
    key: DAGGER,
    id: 'dagger',
    name: 'Dagger',
    damage: { dice: '1d4', type: 'piercing' },
    versatile: null,
    properties: ['F', 'L', 'T'],
  },
  [MACE]: {
    key: MACE,
    id: 'mace',
    name: 'Mace',
    damage: { dice: '1d6', type: 'bludgeoning' },
    versatile: null,
    properties: [],
  },
  [SUN_BLADE]: {
    key: SUN_BLADE,
    id: 'sun-blade',
    name: 'Sun Blade',
    damage: { dice: '1d8', type: 'radiant' },
    versatile: null,
    properties: ['F'],
    weaponBonus: 2,
    attunement: true,
  },
};

const saved: SavedAction[] = [
  {
    id: 's1',
    name: 'Poisoned blade',
    itemRef: DAGGER,
    attack: { v: 1, formula: '1d20 + PROF + DEX' },
  },
  {
    id: 's2',
    name: 'Unarmed Strike',
    unarmed: true,
    damage: [{ v: 1, formula: '1 + STR', type: 'bludgeoning' }],
  },
  // Takes the place of the mace's melee action
  {
    id: 's3',
    name: 'Big swing',
    itemRef: MACE,
    replaces: `gen:${MACE}:melee`,
    attack: { v: 1, formula: '1d20 + STR' },
  },
];

const { battle } = actionsOnSheet({
  stacks: [
    { ref: DAGGER, equipped: true },
    { ref: MACE, equipped: true },
  ],
  catalog: (ref) => items[ref] ?? null,
  saved,
  hidden: [`gen:${DAGGER}:thrown`],
  attributes: { STR: 12, DEX: 16, CON: 10, INT: 10, WIS: 10, CHA: 10 },
  weaponProficiencies: ['simple'],
});

const roller = (over: Partial<Roller> = {}): Roller => ({
  roll: vi.fn(),
  pending: null,
  mode: 'normal',
  party: null,
  ...over,
});

const damageOf = (action: SheetAction): DamageLine[] =>
  (action.damage ?? []).map((line, i) => ({
    what: `action:${action.id}:damage:${i}`,
    text: '1d4+3',
    criticalText: '2d4+3',
    type: line.type,
    versatile: false,
  }));

function Harness({ r }: { r: Roller }) {
  const marks = useCriticalMarks();
  return (
    <>
      <ActionCards
        actions={battle}
        attackBonusOf={(action) => (action.attack ? 6 : null)}
        damageOf={damageOf}
        itemOf={(ref) => (ref ? (items[ref] ?? null) : null)}
        roller={r}
        critical={marks.marked}
        onCriticalChange={marks.set}
      />
      <button
        type="button"
        onClick={() =>
          marks.afterRoll(
            { what: `action:gen:${DAGGER}:melee:attack`, actionId: `gen:${DAGGER}:melee` },
            true,
          )
        }
      >
        crit-hit
      </button>
      <button
        type="button"
        onClick={() =>
          marks.afterRoll(
            { what: `action:gen:${DAGGER}:melee:damage:0`, actionId: `gen:${DAGGER}:melee` },
            false,
          )
        }
      >
        rolled-damage
      </button>
      <button
        type="button"
        onClick={() =>
          marks.afterRoll(
            {
              what: `action:gen:${DAGGER}:melee:attack`,
              actionId: `gen:${DAGGER}:melee`,
              foundMark: true,
            },
            false,
          )
        }
      >
        missed
      </button>
    </>
  );
}

const names = () =>
  within(screen.getByTestId('battle-attacks'))
    .getAllByRole('listitem')
    .map((li) => li.querySelector('h2')!.textContent);

describe('ActionCards', () => {
  it('as ações da Batalha: geradas, salvas, sem a oculta e sem a substituída, sem item no fim', () => {
    renderWithProviders(<Harness r={roller()} />);
    expect(names()).toEqual(['Dagger (melee)', 'Poisoned blade', 'Big swing', 'Unarmed Strike']);
  });

  it('cada uma com acerto e dano, e o what certo', async () => {
    const r = roller({ mode: 'advantage', party: 'Table X' });
    renderWithProviders(<Harness r={r} />);
    await userEvent.click(
      screen.getByRole('button', {
        name: 'To hit +6, Roll Attack: Dagger (melee) with advantage for Table X',
      }),
    );
    expect(r.roll).toHaveBeenCalledWith(
      expect.objectContaining({ what: `action:gen:${DAGGER}:melee:attack` }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Damage 1d4+3, Roll Damage: Unarmed Strike for Table X' }),
    );
    expect(r.roll).toHaveBeenLastCalledWith(
      expect.objectContaining({ what: 'action:s2:damage:0', mode: 'normal' }),
    );
  });

  it('lembretes de propriedade pelo nome', () => {
    renderWithProviders(<Harness r={roller()} />);
    const dagger = screen.getByText('Dagger (melee)').closest('li')!;
    expect(dagger).toHaveTextContent('Piercing · Finesse, Light, Thrown');
  });

  it('crítico marcado sozinho depois de um acerto crítico, só daquela ação, desmarcável, e limpo só no próximo ataque', async () => {
    const r = roller();
    renderWithProviders(<Harness r={r} />);
    const critOf = (name: string) =>
      within(screen.getByText(name).closest('li')!).getByRole('checkbox', {
        name: t.nextCritical,
      });
    expect(critOf('Dagger (melee)')).not.toBeChecked();

    await userEvent.click(screen.getByText('crit-hit'));
    expect(critOf('Dagger (melee)')).toBeChecked();
    expect(critOf('Unarmed Strike')).not.toBeChecked();
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Damage 2d4+3, Roll Damage: Dagger (melee) as a critical',
      }),
    );
    expect(r.roll).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'critical' }));

    await userEvent.click(critOf('Dagger (melee)'));
    expect(critOf('Dagger (melee)')).not.toBeChecked();
    await userEvent.click(critOf('Dagger (melee)'));
    // Every damage line of the hit is critical: the mark stays
    await userEvent.click(screen.getByText('rolled-damage'));
    expect(critOf('Dagger (melee)')).toBeChecked();
    await userEvent.click(screen.getByText('missed'));
    expect(critOf('Dagger (melee)')).not.toBeChecked();
  });

  it('nenhuma edição: sem campos de texto e sem "Ajustar"', () => {
    renderWithProviders(<Harness r={roller()} />);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Adjust/ })).not.toBeInTheDocument();
  });

  it('sem ações: diz como ter uma', () => {
    renderWithProviders(
      <ActionCards
        actions={[]}
        attackBonusOf={() => null}
        damageOf={() => []}
        itemOf={() => null}
        roller={roller()}
        critical={new Set()}
        onCriticalChange={vi.fn()}
      />,
    );
    expect(screen.getByText(t.attacksEmpty)).toBeInTheDocument();
    // Without a place to equip (a sheet only read), no way to the Inventory
    expect(screen.queryByRole('link', { name: t.attacksEmptyLink })).not.toBeInTheDocument();
  });

  it('sem ações, para quem edita: um toque leva ao Inventário', () => {
    renderWithProviders(
      <ActionCards
        actions={[]}
        attackBonusOf={() => null}
        damageOf={() => []}
        itemOf={() => null}
        roller={roller()}
        critical={new Set()}
        onCriticalChange={vi.fn()}
        inventoryHref="/system/dnd5e/character/c1/inventory?party=p1"
      />,
    );
    expect(screen.getByRole('link', { name: t.attacksEmptyLink })).toHaveAttribute(
      'href',
      '/system/dnd5e/character/c1/inventory?party=p1',
    );
  });

  it('useCriticalMarks: um acerto sem crítico não marca', () => {
    const { result } = renderHook(() => useCriticalMarks());
    act(() => result.current.afterRoll({ what: 'action:a:attack', actionId: 'a' }, false));
    expect(result.current.marked.has('a')).toBe(false);
  });

  it('a arma que pede sintonização diz o bônus que ficou fora', () => {
    const only = actionsOnSheet({
      stacks: [{ ref: SUN_BLADE, equipped: true }],
      catalog: (ref) => items[ref] ?? null,
      saved: [],
      hidden: [],
      attributes: { STR: 12, DEX: 16, CON: 10, INT: 10, WIS: 10, CHA: 10 },
      weaponProficiencies: ['martial'],
    }).battle;
    renderWithProviders(
      <ActionCards
        actions={only}
        attackBonusOf={() => 5}
        damageOf={damageOf}
        itemOf={(ref) => (ref ? (items[ref] ?? null) : null)}
        roller={roller()}
        critical={new Set()}
        onCriticalChange={vi.fn()}
        inventoryHref="/inventory"
      />,
    );
    const note = messages.characters.actions.attunementBonus.replace('{bonus}', '2');
    expect(screen.getByText(note)).toBeInTheDocument();
  });
});

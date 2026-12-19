import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { messages } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SheetFieldset } from '@frontend/components/character/sheet/SheetFieldset';
import { SheetSourceContext } from '@frontend/hooks/useSheetSource';
import { characterChanges } from '@frontend/lib/character-changes';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import { ArmorClassBlock } from './ArmorClassBlock';
import { SheetArmorClassValue } from './ArmorClassValue';

const t = messages.armorClass;

const inventory = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('@frontend/hooks/useInventory', () => ({ useInventory: () => inventory.value }));
vi.mock('@frontend/hooks/useItems', () => ({
  useItems: () => ({
    isLoading: false,
    byKey: new Map([
      ['dnd5e:srd-5.1:item:chain-mail', { name: 'Chain Mail', ac: 16 }],
      ['dnd5e:srd-5.1:item:leather-armor', { name: 'Leather Armor', ac: 11 }],
    ]),
  }),
}));
const classes = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('@frontend/hooks/useClassResources', () => ({ useClassResources: () => classes.value }));

const item = (id: string, name: string, armorType: string, ac: number) => ({
  id: `entry-${id}`,
  ref: `dnd5e:srd-5.1:item:${id}`,
  equipped: true,
  item: { id, name, category: armorType === 'shield' ? 'shield' : 'armor', armorType, ac },
});
const MAIL = item('chain-mail', 'Chain Mail', 'heavy', 16);
const LEATHER = item('leather-armor', 'Leather Armor', 'light', 11);
const SHIELD = item('shield', 'Shield', 'shield', 2);
const GONE = { id: 'x', ref: 'dnd5e:srd-5.1:item:old-mail', equipped: true, item: null };

const refetch = vi.fn();
const setArmorBase = vi.fn();
const equip = (...items: unknown[]) => {
  inventory.value = { inventory: { containers: [], items }, failed: false, refetch, setArmorBase };
};

const character = {
  ...createDnD5eCharacter('owner', 'Thor', { ac: 14 }),
  id: 'c1',
} as DnD5eCharacter;
const automatic = { acAutomatic: true } as Partial<DnD5eCharacter>;

const renderBlock = (overrides: Partial<DnD5eCharacter> = {}) =>
  renderWithCharacter(
    <>
      <ArmorClassBlock inputClassName="" />
      <p data-testid="elsewhere">
        <SheetArmorClassValue />
      </p>
    </>,
    { ...character, ...overrides },
  );
const field = () => screen.getByLabelText('AC', { exact: true });
const opener = () => screen.getByRole('button', { name: /where the AC comes from/ });
const openDialog = async () => {
  await userEvent.click(opener());
  return within(screen.getByRole('dialog', { name: t.title }));
};

describe('CA da ficha', () => {
  beforeEach(() => {
    refetch.mockClear();
    equip();
    classes.value = { content: null, loading: false, failed: false };
  });

  it('ficha de antes: o número salvo, "Manual", e nada a salvar', async () => {
    equip(MAIL, SHIELD);
    const { isDirty } = renderBlock();
    expect(field()).toHaveValue('14');
    expect(screen.getByTestId('elsewhere')).toHaveTextContent('14');
    expect(opener()).toHaveTextContent(t.manual);

    const dialog = await openDialog();
    expect(dialog.getByRole('button', { name: 'Use automatic (18)' })).toBeInTheDocument();
    expect(isDirty()).toBe(false);
  });

  it('vai para o automático com a origem do número, e digitar volta a manual', async () => {
    equip(MAIL, SHIELD);
    const { draft } = renderBlock();
    const dialog = await openDialog();

    const button = dialog.getByRole('button', { name: 'Use automatic (18)' });
    await userEvent.click(button);
    expect(draft()).toMatchObject({ ac: 14, acAutomatic: true });
    // The same button, renamed: the focus isn't lost
    expect(button).toHaveFocus();
    expect(button).toHaveTextContent(t.byHand);
    const rows = dialog
      .getAllByRole('definition')
      .map((dd) => [dd.previousElementSibling?.textContent, dd.textContent]);
    expect(rows).toEqual([
      ['Chain Mail', '16'],
      ['Shield', '+2'],
      [t.total, '18'],
    ]);

    // "Set by hand" goes to the field
    await userEvent.click(button);
    await waitFor(() => expect(field()).toHaveFocus());
    expect(field()).toHaveValue('18');
    expect(screen.getByTestId('elsewhere')).toHaveTextContent('18');

    await userEvent.clear(field());
    await userEvent.type(field(), '20');
    expect(draft()).toMatchObject({ ac: 20, acAutomatic: false });
    expect(opener()).toHaveTextContent(t.manual);
    expect(screen.getByTestId('elsewhere')).toHaveTextContent('20');
  });

  it('digitar o próprio número automático também o fixa', () => {
    equip(MAIL);
    const { draft } = renderBlock(automatic);
    fireEvent.change(field(), { target: { value: '' } });
    expect(draft().acAutomatic).toBe(true);
    fireEvent.change(field(), { target: { value: '16' } });
    expect(draft()).toMatchObject({ ac: 16, acAutomatic: false });
  });

  it('esvaziar o campo da automática e sair: continua automática, sem nada a salvar', async () => {
    equip(MAIL);
    const { draft, isDirty } = renderBlock(automatic);
    await userEvent.clear(field());
    await userEvent.tab();
    expect(field()).toHaveValue('16');
    expect(field()).not.toHaveAttribute('aria-invalid', 'true');
    expect(opener()).toHaveTextContent(t.automatic);
    expect(draft().acAutomatic).toBe(true);
    expect(isDirty()).toBe(false);
  });

  it('digitar um número na automática e esvaziar o campo volta para a automática, sem nada a salvar', async () => {
    equip(MAIL);
    const { draft } = renderBlock(automatic);
    await userEvent.clear(field());
    await userEvent.type(field(), '1');
    expect(draft()).toMatchObject({ ac: 1, acAutomatic: false });
    await userEvent.clear(field());
    await userEvent.tab();
    expect(field()).toHaveValue('16');
    expect(opener()).toHaveTextContent(t.automatic);
    expect(draft()).toMatchObject({ ac: 14, acAutomatic: true });
    // The draft still holds the two fields, equal to what is saved: a save sends nothing
    expect(characterChanges({ ...character, ...automatic } as DnD5eCharacter, draft())).toEqual({});
  });

  it('digitar um número e sair o deixa manual, e esvaziar depois mostra o erro como antes', async () => {
    equip(MAIL);
    const { draft } = renderBlock(automatic);
    await userEvent.clear(field());
    await userEvent.type(field(), '12');
    await userEvent.tab();
    expect(draft()).toMatchObject({ ac: 12, acAutomatic: false });
    await userEvent.click(field());
    await userEvent.clear(field());
    await userEvent.tab();
    expect(field()).toHaveValue('');
    expect(opener()).toHaveTextContent(t.manual);
    expect(draft()).toMatchObject({ ac: 12, acAutomatic: false });
  });

  it('esvaziar o campo da manual mostra o erro, como antes', async () => {
    renderBlock();
    await userEvent.clear(field());
    await userEvent.tab();
    expect(field()).toHaveValue('');
    expect(opener()).toHaveTextContent(t.manual);
  });

  it('duas armaduras: sem número em lugar nenhum, com o motivo e os itens', async () => {
    equip(MAIL, LEATHER);
    renderBlock(automatic);
    expect(field()).toHaveValue('');
    expect(field()).toHaveAttribute('placeholder', '—');
    expect(screen.getByTestId('elsewhere')).toHaveTextContent(t.unknown);
    expect(opener()).toHaveAccessibleName(/Needs your attention/);

    const dialog = await openDialog();
    expect(
      dialog.getByText(/More than one armor is equipped: Chain Mail, Leather Armor\./),
    ).toBeInTheDocument();
  });

  it('classe salva estragada (não é texto): a ficha abre, sem número e com o motivo', async () => {
    equip(MAIL);
    renderBlock({ ...automatic, class: 5 as never });
    expect(field()).toHaveValue('');
    expect(screen.getByTestId('elsewhere')).toHaveTextContent(t.unknown);
    const dialog = await openDialog();
    expect(dialog.getByText(t.reasons['unreadable-sheet'])).toBeInTheDocument();
  });

  it('item que saiu do catálogo aparece pelo id do livro', async () => {
    equip(GONE);
    renderBlock(automatic);
    const dialog = await openDialog();
    expect(dialog.getByText(/no longer in the catalog \(old-mail\)/)).toBeInTheDocument();
  });

  it('enquanto os itens carregam, não há número nem aviso; se falham, dá para tentar de novo', async () => {
    inventory.value = { inventory: undefined, failed: false, refetch };
    const { unmount } = renderBlock(automatic);
    expect(field()).toHaveValue('');
    expect(field()).toHaveAttribute('placeholder', '…');
    expect(opener()).not.toHaveAccessibleName(/attention/);
    unmount();

    inventory.value = { inventory: undefined, failed: true, refetch };
    renderBlock(automatic);
    expect(opener()).toHaveAccessibleName(/attention/);
    const dialog = await openDialog();
    await userEvent.click(dialog.getByRole('button', { name: messages.common.retry }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('a ficha manual não fica sem CA quando os itens falham', () => {
    inventory.value = { inventory: undefined, failed: true, refetch };
    renderBlock();
    expect(field()).toHaveValue('14');
    expect(opener()).not.toHaveAccessibleName(/attention/);
  });

  describe('com a classe', () => {
    const content = (classId: string, edition: string, armor: string[] = []) => ({
      content: {
        classId,
        edition,
        hitDie: 12,
        features: [{ id: 'unarmored-defense', level: 1, name: 'Unarmored Defense' }],
        subclassFeatures: [],
        subclass: { id: 'x', names: [], resources: [] },
        choices: [],
        resources: [],
        tables: [],
        proficiencies: {
          savingThrows: [],
          armor,
          weapons: [],
          tools: [],
          skills: { count: 0, from: [] },
        },
      },
      loading: false,
      failed: false,
    });
    const attributes = { ...character.attributes, DEX: 14, CON: 16, WIS: 16 };

    it('mostra o nome da fórmula e cada atributo', async () => {
      classes.value = content('barbarian', '2014');
      renderBlock({ ...automatic, class: 'barbarian', edition: '2014', attributes });
      expect(field()).toHaveValue('15');
      expect(opener()).not.toHaveAccessibleName(/attention/);
      const dialog = await openDialog();
      expect(dialog.getAllByRole('term').map((dt) => dt.textContent)).toEqual([
        'Unarmored Defense (Barbarian)',
        'Dexterity',
        'Constitution',
        t.total,
      ]);
    });

    it('sem edição diz por que a fórmula ficou de fora, e o cartão pede atenção', async () => {
      classes.value = content('monk', '2014');
      renderBlock({ ...automatic, class: 'monk', attributes });
      expect(field()).toHaveValue('12');
      expect(opener()).toHaveAccessibleName(/attention/);
      const dialog = await openDialog();
      expect(dialog.getByText(/this sheet has no rules edition/)).toBeInTheDocument();
    });

    it.each([
      ['2014', '18'],
      ['2024', '16'],
    ] as const)('sem treino em %s: CA %s e a consequência', async (edition, ac) => {
      classes.value = content('wizard', edition);
      equip(MAIL, SHIELD);
      renderBlock({ ...automatic, class: 'wizard', edition, attributes });
      expect(field()).toHaveValue(ac);
      const dialog = await openDialog();
      expect(
        dialog.getByText(
          edition === '2014' ? /Not proficient with Shield/ : /Shield: it adds nothing to the AC/,
        ),
      ).toBeInTheDocument();
    });
  });

  it('na ficha só de leitura abre pelo teclado, e não oferece mudar nada', () => {
    equip(MAIL);
    renderWithCharacter(
      <SheetSourceContext.Provider
        value={{ readOnly: true, partyId: 'p1', apiPath: '/x', pagesPath: '/x', embedded: true }}
      >
        <SheetFieldset>
          <ArmorClassBlock inputClassName="" />
        </SheetFieldset>
      </SheetSourceContext.Provider>,
      { ...character, ...automatic },
    );
    expect(field()).toBeDisabled();
    // fireEvent: user-event counts a <span> in a disabled fieldset as disabled, browsers don't
    fireEvent.keyDown(opener(), { key: 'Enter' });
    const dialog = within(screen.getByRole('dialog', { name: t.title }));
    expect(dialog.getByText('Chain Mail')).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: t.byHand })).toBeNull();
    expect(dialog.queryByRole('button', { name: /Use automatic/ })).toBeNull();
  });
});

describe('dado salvo que nenhuma regra espera', () => {
  beforeEach(() => {
    equip(MAIL);
    classes.value = { content: null, loading: false, failed: false };
  });
  const broken = { attributes: null } as unknown as Partial<DnD5eCharacter>;

  it('automática: CA desconhecida com o motivo, sem quebrar a ficha', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderBlock({ ...automatic, ...broken });
    expect(field()).toHaveValue('');
    const dialog = await openDialog();
    expect(dialog.getByText(t.reasons['unreadable-sheet'])).toBeInTheDocument();
    error.mockRestore();
  });

  it('manual: continua o número digitado', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderBlock(broken);
    expect(field()).toHaveValue('14');
    error.mockRestore();
  });
});

describe('armadura mágica genérica (AC-M)', () => {
  const PLUS1 = {
    id: 'entry-plus1',
    ref: 'dnd5e:srd-5.1:item:1-armor',
    equipped: true,
    quantity: 1,
    item: {
      id: '1-armor',
      name: 'Armor, +1',
      category: 'armor',
      ac: null,
      acBonus: { value: 1 },
      armorBase: {
        options: ['dnd5e:srd-5.1:item:chain-mail', 'dnd5e:srd-5.1:item:leather-armor'],
      },
    },
  };

  beforeEach(() => {
    setArmorBase.mockClear();
    classes.value = { content: null, loading: false, failed: false };
  });

  it('sem a armadura escolhida: a CA pede a escolha, e escolher salva na entrada', async () => {
    equip(PLUS1);
    renderBlock(automatic);
    expect(field()).toHaveValue('');
    const dialog = await openDialog();
    expect(
      dialog.getByText(t.reasons['choose-base'].replace('{items}', 'Armor, +1')),
    ).toBeInTheDocument();

    const picker = dialog.getByRole('combobox', {
      name: messages.characters.inventory.armorBase.label,
    });
    await userEvent.click(picker);
    await userEvent.click(screen.getByRole('option', { name: 'Chain Mail (AC 16)' }));
    expect(setArmorBase).toHaveBeenCalledWith(
      'entry-plus1',
      'dnd5e:srd-5.1:item:chain-mail',
      expect.any(Function),
    );
  });

  it('feita de cota de malha: a armadura, o bônus mágico e o total', async () => {
    equip({
      ...PLUS1,
      base: 'dnd5e:srd-5.1:item:chain-mail',
      item: {
        ...PLUS1.item,
        name: 'Armor, +1 (Chain Mail)',
        ac: 16,
        armorType: 'heavy',
        armorBase: { ...PLUS1.item.armorBase, chosen: 'dnd5e:srd-5.1:item:chain-mail' },
      },
    });
    renderBlock(automatic);
    expect(field()).toHaveValue('17');
    const dialog = await openDialog();
    const rows = dialog
      .getAllByRole('definition')
      .map((dd) => [dd.previousElementSibling?.textContent, dd.textContent]);
    expect(rows).toEqual([
      ['Armor, +1 (Chain Mail)', '16'],
      [t.parts.magic.replace('{item}', 'Armor, +1 (Chain Mail)'), '+1'],
      [t.total, '17'],
    ]);
  });

  it('com sintonização: a CA da armadura conta, o bônus fica fora com o motivo', async () => {
    equip({
      ...MAIL,
      item: {
        ...MAIL.item,
        name: 'Red Dragon Scale Mail',
        acBonus: { value: 1, attunement: true },
      },
    });
    renderBlock(automatic);
    expect(field()).toHaveValue('16');
    const dialog = await openDialog();
    expect(
      dialog.getByText(
        t.gaps.magicAttunement.replace('{item}', 'Red Dragon Scale Mail').replace('{value}', '1'),
      ),
    ).toBeInTheDocument();
  });
});

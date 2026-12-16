import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Spell } from '@frontend/types/spells';

import { Spellbook } from './Spellbook';
import { useSpellDisplay } from './spell-card/hooks/useSpellDisplay';

// Counts card renders: every SpellCard render calls useSpellDisplay once
vi.mock('./spell-card/hooks/useSpellDisplay', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./spell-card/hooks/useSpellDisplay')>();
  return { ...actual, useSpellDisplay: vi.fn(actual.useSpellDisplay) };
});

vi.mock('@frontend/hooks/useConditions', () => {
  const list = [
    {
      key: 'dnd5e:srd-5.1:condition:frightened',
      id: 'frightened',
      edition: '2014',
      name: 'Frightened 14',
    },
    {
      key: 'dnd5e:srd-5.2:condition:frightened',
      id: 'frightened',
      edition: '2024',
      name: 'Frightened 24',
    },
    { key: 'dnd5e:srd-5.2:condition:prone', id: 'prone', edition: '2024', name: 'Prone' },
  ];
  return {
    useConditions: () => ({ list, byKey: new Map(list.map((c) => [c.key, c])), isLoading: false }),
  };
});

const t = messages.characters;

function spell(id: string, name: string, level: number, isPrepared = false): Spell {
  return {
    id,
    name,
    level,
    school: 'evocation',
    components: ['V', 'S'],
    castingTime: 'action',
    castingValue: 1,
    isPrepared,
  };
}

const SPELLS = [
  spell('fireball', 'Fireball', 3),
  spell('light', 'Light', 0),
  spell('counterspell', 'Counterspell', 3),
  spell('fly', 'Fly', 3, true),
  spell('mage-hand', 'Mage Hand', 0),
];

/** Spell names in the order their cards are rendered. */
function renderedSpellNames() {
  return screen
    .getAllByRole('article')
    .map((card) => document.getElementById(card.getAttribute('aria-labelledby')!)!.textContent);
}

function card(name: string) {
  return screen.getByRole('article', { name: new RegExp(name) });
}

const DAMAGED: Spell = {
  ...spell('dnd5e:homebrew:spell:x', 'Broken Bolt', 0, true),
  homebrew: { updatedAt: '', archived: false, invalid: true, levelUnknown: true },
};

describe('Spellbook: magia homebrew com o nível estragado (#420)', () => {
  it('um truque que ficou marcado como preparado pode ser desmarcado; os outros não têm botão', async () => {
    renderWithProviders(
      <Spellbook
        characterSpells={[spell('light', 'Light', 0), spell('spark', 'Spark', 0, true)]}
        onTogglePrepared={vi.fn()}
      />,
    );
    expect(within(card('Spark')).getByRole('button', { name: t.unprepareSpell })).toBeEnabled();
    expect(within(card('Light')).queryByRole('button', { name: /repare/ })).not.toBeInTheDocument();

    // The button goes away with the mark, so the focus moves to the card
    await userEvent.click(within(card('Spark')).getByRole('button', { name: t.unprepareSpell }));
    expect(screen.getByRole('button', { name: /Expand Spark/ })).toHaveFocus();
  });

  it('aberta, o texto de níveis maiores não fala de truque', async () => {
    renderWithProviders(
      <Spellbook characterSpells={[{ ...DAMAGED, higherLevel: 'More light.' }]} />,
    );
    await userEvent.click(screen.getByRole('button', { name: /Broken Bolt/ }));
    expect(await screen.findByText(new RegExp(t.atHigherLevels))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(t.cantripUpgrade))).not.toBeInTheDocument();
  });

  it('não passa por truque: fica num grupo próprio, no fim, e dá para despreparar', async () => {
    const onTogglePrepared = vi.fn();
    renderWithProviders(
      <Spellbook characterSpells={[DAMAGED, ...SPELLS]} onTogglePrepared={onTogglePrepared} />,
    );

    expect(renderedSpellNames().at(-1)).toBe('Broken Bolt');
    const group = screen.getByRole('region', { name: t.levelUnknown });
    expect(within(group).getAllByRole('article')).toHaveLength(1);
    expect(
      within(screen.getByRole('region', { name: t.cantrips })).getAllByRole('article'),
    ).toHaveLength(2);
    expect(screen.getByRole('link', { name: /^Level unknown/ })).toBeInTheDocument();

    await userEvent.click(within(group).getByRole('button', { name: t.unprepareSpell }));
    expect(onTogglePrepared).toHaveBeenCalledWith(DAMAGED.id, false);
  });
});

describe('Spellbook', () => {
  it('sem magias, convida a adicionar a primeira', async () => {
    const user = userEvent.setup();
    const onAddSpell = vi.fn();
    renderWithProviders(<Spellbook characterSpells={[]} onAddSpell={onAddSpell} />);

    expect(screen.getByText(messages.spellsDrawer.emptyState)).toBeInTheDocument();
    expect(screen.getByText(messages.spellsDrawer.emptyStateHint)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.spells.addBtn }));
    expect(onAddSpell).toHaveBeenCalled();
  });

  it('sem como adicionar (ficha só leitura), o vazio não pede para procurar magias', () => {
    renderWithProviders(<Spellbook characterSpells={[]} />);

    expect(screen.getByText(messages.spellsDrawer.emptyState)).toBeInTheDocument();
    expect(screen.queryByText(messages.spellsDrawer.emptyStateHint)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.spells.addBtn })).not.toBeInTheDocument();
  });

  it('mostra todos os níveis numa lista só, em ordem, com atalhos no índice', () => {
    renderWithProviders(<Spellbook characterSpells={SPELLS} />);

    const index = screen.getByRole('navigation', { name: t.spellbookIndex });
    const links = within(index).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Cantrips2', 'Level 33']);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '#spell-level-0',
      '#spell-level-3',
    ]);
    expect(links[0]).toHaveAttribute('aria-current', 'location');

    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      t.cantrips,
      'Level 3 Spells',
    ]);
  });

  describe('destaque do índice', () => {
    let report: (entries: Partial<IntersectionObserverEntry>[]) => void = () => {};
    beforeEach(() => {
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
            report = callback;
          }
          observe() {}
          disconnect() {}
        },
      );
    });
    afterEach(() => vi.unstubAllGlobals());

    const section = (level: number) => document.getElementById(`spell-level-${level}`)!;
    // The callback measures every section itself: `top` is where this one now is on screen.
    // jsdom has no CSS, so a jump leaves the section's top at 0 (no scroll padding or margin)
    const crossing = (level: number, isIntersecting: boolean, top = 0) => {
      vi.spyOn(section(level), 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);
      return { target: section(level), isIntersecting };
    };
    const current = () =>
      within(screen.getByRole('navigation', { name: t.spellbookIndex }))
        .getAllByRole('link')
        .find((link) => link.getAttribute('aria-current') === 'location')?.textContent;

    // After a jump the end of the section before is still on screen, above the line
    it('depois do salto, destaca o nível do salto, e não o anterior', () => {
      renderWithProviders(<Spellbook characterSpells={SPELLS} />);

      act(() => report([crossing(0, true, -300), crossing(3, true, 0)]));

      expect(current()).toBe('Level 33');
    });

    // Each callback only brings the sections that changed
    it('voltando para cima, o nível de cima volta a ser o destacado', () => {
      renderWithProviders(<Spellbook characterSpells={SPELLS} />);
      act(() => report([crossing(0, true, -300), crossing(3, true, 0)]));

      act(() => report([crossing(3, false, 400)]));

      expect(current()).toBe('Cantrips2');
    });

    // A one-spell level is short: the next one starts in the upper part of the screen too
    it('depois do salto para um nível curto, destaca ele, e não o seguinte', () => {
      renderWithProviders(
        <Spellbook
          characterSpells={[
            ...SPELLS,
            spell('magic-missile', 'Magic Missile', 1),
            spell('shatter', 'Shatter', 2),
          ]}
        />,
      );

      act(() =>
        report([
          crossing(0, true, -500),
          crossing(1, true, 0),
          crossing(2, true, 180),
          crossing(3, false, 600),
        ]),
      );

      expect(current()).toBe('Level 11');
    });
  });

  it('em cada nível, as preparadas primeiro e o resto em ordem alfabética', () => {
    renderWithProviders(<Spellbook characterSpells={SPELLS} />);

    expect(renderedSpellNames()).toEqual(['Light', 'Mage Hand', 'Fly', 'Counterspell', 'Fireball']);
  });

  it('conta as magias do nível no singular e no plural', () => {
    renderWithProviders(<Spellbook characterSpells={[...SPELLS, spell('wish', 'Wish', 9)]} />);

    const level9 = screen.getByRole('region', { name: 'Level 9 Spells' });
    expect(within(level9).getByText('1 spell')).toBeInTheDocument();
    const level3 = screen.getByRole('region', { name: 'Level 3 Spells' });
    expect(within(level3).getByText('3 spells')).toBeInTheDocument();
  });

  it('prepara e desprepara no card recolhido; esquece só com ele aberto', async () => {
    const user = userEvent.setup();
    const onTogglePrepared = vi.fn();
    const onForgetSpell = vi.fn();
    renderWithProviders(
      <Spellbook
        characterSpells={SPELLS}
        onTogglePrepared={onTogglePrepared}
        onForgetSpell={onForgetSpell}
      />,
    );
    await user.click(within(card('Fireball')).getByRole('button', { name: t.prepareSpell }));
    await user.click(within(card('Fly')).getByRole('button', { name: t.unprepareSpell }));
    // jsdom ignores `inert` in role queries, so check the attribute on the hidden content.
    expect(
      within(card('Counterspell')).getByRole('button', { name: t.forgetSpell }).closest('[inert]'),
    ).not.toBeNull();
    await user.click(within(card('Counterspell')).getByRole('button', { name: /Expand/ }));
    await user.click(within(card('Counterspell')).getByRole('button', { name: t.forgetSpell }));

    expect(onTogglePrepared).toHaveBeenNthCalledWith(1, 'fireball', true);
    expect(onTogglePrepared).toHaveBeenNthCalledWith(2, 'fly', false);
    expect(onForgetSpell).toHaveBeenCalledWith('counterspell');
  });

  it('truques não podem ser preparados', () => {
    renderWithProviders(<Spellbook characterSpells={SPELLS} />);

    expect(
      within(card('Light')).queryByRole('button', { name: t.prepareSpell }),
    ).not.toBeInTheDocument();
  });

  it('expande uma magia por vez', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Spellbook characterSpells={SPELLS} />);

    const expandLight = within(card('Light')).getByRole('button', { name: /Expand Light/ });
    await user.click(expandLight);
    expect(expandLight).toHaveAttribute('aria-expanded', 'true');

    await user.click(within(card('Mage Hand')).getByRole('button', { name: /Expand Mage Hand/ }));
    expect(expandLight).toHaveAttribute('aria-expanded', 'false');
  });

  it('abrir um card só re-renderiza os cards que mudaram', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Spellbook characterSpells={SPELLS} />);
    const renders = vi.mocked(useSpellDisplay);

    renders.mockClear();
    await user.click(within(card('Light')).getByRole('button', { name: /Expand Light/ }));
    expect(renders).toHaveBeenCalledTimes(1);

    // Opening another closes Light: those two re-render, the other three don't
    renders.mockClear();
    await user.click(within(card('Fly')).getByRole('button', { name: /Expand Fly/ }));
    expect(renders).toHaveBeenCalledTimes(2);
  });

  describe('busca e filtros', () => {
    const f = t.spellbookFilters;

    it('busca pelo nome e as contagens do índice seguem o filtro', async () => {
      const user = userEvent.setup();
      renderWithProviders(<Spellbook characterSpells={SPELLS} />);

      await user.type(screen.getByRole('searchbox', { name: f.searchLabel }), 'fire');

      expect(renderedSpellNames()).toEqual(['Fireball']);
      const index = screen.getByRole('navigation', { name: t.spellbookIndex });
      expect(
        within(index)
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['Level 31']);
      expect(screen.getByRole('status')).toHaveTextContent('1 of 5 spells');
    });

    it('só as preparadas', async () => {
      const user = userEvent.setup();
      renderWithProviders(<Spellbook characterSpells={SPELLS} />);

      const prepared = screen.getByRole('button', { name: f.prepared });
      await user.click(prepared);

      expect(prepared).toHaveAttribute('aria-pressed', 'true');
      expect(renderedSpellNames()).toEqual(['Fly']);
    });

    it('o select de condição só oferece as que as magias têm, e filtra', async () => {
      const user = userEvent.setup();
      const withCondition = [
        {
          ...spell('cause-fear', 'Cause Fear', 1),
          conditions: ['dnd5e:srd-5.2:condition:frightened'],
        },
        spell('light', 'Light', 0),
      ];
      renderWithProviders(<Spellbook characterSpells={withCondition} />);

      await user.click(screen.getByRole('combobox', { name: messages.conditions.filter }));
      expect(screen.getByRole('option', { name: 'Frightened 24' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Prone' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('option', { name: 'Frightened 24' }));
      expect(renderedSpellNames()).toEqual(['Cause Fear']);
    });

    it('quando nada bate, mostra um estado vazio que limpa os filtros', async () => {
      const user = userEvent.setup();
      renderWithProviders(<Spellbook characterSpells={SPELLS} />);

      await user.type(screen.getByRole('searchbox', { name: f.searchLabel }), 'wish');
      expect(screen.getByText(f.noMatchTitle)).toBeInTheDocument();
      expect(screen.queryByRole('article')).not.toBeInTheDocument();

      // The bar has one too; the empty state's comes last
      await user.click(screen.getAllByRole('button', { name: f.clear }).at(-1)!);
      expect(renderedSpellNames()).toHaveLength(SPELLS.length);
      expect(screen.getByRole('searchbox', { name: f.searchLabel })).toHaveValue('');
    });
  });
});

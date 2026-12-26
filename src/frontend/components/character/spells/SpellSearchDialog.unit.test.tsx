import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { messages } from '@tests/helpers/render';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { rpgWorldApi } from '@client';

import type { Spell } from '@frontend/types/spells';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import SpellSearchDialog from './SpellSearchDialog';

vi.mock('@client', () => ({ rpgWorldApi: { get: vi.fn() } }));
// The condition catalog is its own request; these tests only count the spell ones
const catalog = vi.hoisted(() => ({
  list: [] as Array<{
    key: string;
    id: string;
    edition: string;
    name: string;
    untranslated?: boolean;
  }>,
}));
const frightened = (edition: '2014' | '2024', name: string, untranslated = false) => ({
  key: `dnd5e:srd-${edition === '2014' ? '5.1' : '5.2'}:condition:frightened`,
  id: 'frightened',
  edition,
  name,
  untranslated,
});
vi.mock('@frontend/hooks/useItems', () => ({
  useItems: () => ({ list: [], byKey: new Map(), isLoading: false }),
}));

vi.mock('@frontend/hooks/useConditions', () => ({
  useConditions: () => ({ list: catalog.list, byKey: new Map(), isLoading: false }),
}));

const api = vi.mocked(rpgWorldApi);
/** The person's homebrew spells, as `/api/homebrew/spells` answers. */
let homebrew: Spell[] = [];

const homebrewSpell = (
  name: string,
  classes: string[],
  edition: '2014' | '2024' = '2024',
  n = classes.length,
): Spell => ({
  id: `dnd5e:homebrew:spell:0b6f8a2e-4c1d-4e5f-9a7b-${String(n).padStart(12, '0')}`,
  name,
  level: 1,
  school: 'evocation',
  classes,
  edition,
  castingTime: 'action',
  homebrew: { updatedAt: '2026-12-14T00:00:00Z', archived: false },
});
const t = messages.spellsDrawer;

function spells(count: number, offset = 0): Spell[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `spell-${offset + i}`,
    name: `Spell ${offset + i}`,
    level: 1,
    school: 'evocation',
    castingTime: 'action',
  }));
}

/** A class's content as the API gives it: only casters have `spellcasting`. */
function classContent(url: string) {
  const id = new URLSearchParams(url.split('?')[1]).get('class');
  const casters = ['bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'];
  return {
    classId: id,
    ...(casters.includes(id ?? '') && { spellcasting: { ability: 'INT' } }),
  };
}

/** Query params of every spell search so far, prefetches of the next page included. */
function queries() {
  return api.get.mock.calls
    .filter(
      ([url]) =>
        !(url as string).startsWith('/api/content/classes') &&
        !(url as string).startsWith('/api/homebrew/'),
    )
    .map(([url]) => Object.fromEntries(new URLSearchParams((url as string).split('?')[1])));
}

/** Query params of the last search the user asked for (not a prefetch of the next page). */
function lastQuery() {
  return queries().findLast((q) => q.page === '0')!;
}

function renderDialog(
  characterClass = '',
  learnedSpells: string[] = [],
  edition?: '2014' | '2024',
) {
  const character = {
    ...createDnD5eCharacter('owner', 'Elminster', { class: characterClass }),
    ...(edition && { edition }),
    id: 'c1',
  } as DnD5eCharacter;
  return renderWithCharacter(
    <SpellSearchDialog
      isOpen
      onClose={vi.fn()}
      learnedSpells={learnedSpells}
      onLearnSpell={vi.fn()}
      onForgetSpell={vi.fn()}
    />,
    character,
  );
}

describe('SpellSearchDialog', () => {
  beforeEach(() => {
    api.get.mockReset();
    homebrew = [];
    catalog.list = [frightened('2014', 'Frightened'), frightened('2024', 'Frightened')];
    api.get.mockImplementation(async (url: string) => {
      if (url.startsWith('/api/content/classes')) return classContent(url);
      if (url.startsWith('/api/homebrew/spells')) return homebrew;
      const page = Number(new URLSearchParams(url.split('?')[1]).get('page'));
      return { data: spells(12, page * 12), total: 30 };
    });
  });

  it('classe que não conjura (Guerreiro) não vira filtro: a lista abre com magias', async () => {
    renderDialog('Fighter');

    await waitFor(() => expect(lastQuery().class).toBeUndefined());
    // Nothing the person set: no filter counted, and the class select says all classes
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: t.filterLabels.class })).toHaveTextContent(
      t.allClasses,
    );
    expect(await screen.findByText('Spell 0')).toBeInTheDocument();
  });

  it('manda a condição escolhida para a busca', async () => {
    const user = userEvent.setup();
    renderDialog();
    await waitFor(() => expect(lastQuery()).toBeDefined());

    await user.click(screen.getByRole('combobox', { name: messages.conditions.filter }));
    // Both editions list it; the select shows it once
    await user.click(screen.getByRole('option', { name: 'Frightened' }));

    await waitFor(() => expect(lastQuery().condition).toBe('frightened'));
  });

  it('lista a condição pelo nome traduzido, mesmo que seja o da edição de 2014', async () => {
    catalog.list = [frightened('2014', 'Amedrontado'), frightened('2024', 'Frightened', true)];
    const user = userEvent.setup();
    renderDialog();
    await waitFor(() => expect(lastQuery()).toBeDefined());

    await user.click(screen.getByRole('combobox', { name: messages.conditions.filter }));
    expect(screen.getByRole('option', { name: 'Amedrontado' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Frightened' })).not.toBeInTheDocument();
  });

  it('começa na classe do personagem, sem contar como filtro, e limpar volta para ela', async () => {
    const user = userEvent.setup();
    renderDialog('Wizard');

    await waitFor(() => expect(lastQuery().class).toBe('wizard'));
    // What came from the sheet isn't a filter the person set
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Clear filters/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: t.filterLabels.class }));
    await user.click(screen.getByRole('option', { name: t.allClasses }));
    await user.click(screen.getByRole('combobox', { name: t.filterLabels.level }));
    await user.click(screen.getByRole('option', { name: messages.characters.cantrip }));
    await waitFor(() => expect(lastQuery().class).toBeUndefined());
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters (2)' }));
    // The first search again (from the cache, so the selects say it, not a new request)
    expect(screen.getByRole('combobox', { name: t.filterLabels.class })).toHaveTextContent(
      messages.spellsData.classes.wizard,
    );
    expect(screen.getByRole('combobox', { name: t.filterLabels.level })).toHaveTextContent(
      t.allLevels,
    );
    expect(screen.getByRole('combobox', { name: t.filterLabels.edition })).toHaveTextContent(
      t.editions['2024'],
    );
    expect(screen.queryByRole('button', { name: /Clear filters/ })).not.toBeInTheDocument();
  });

  it('cada filtro tem um rótulo visível ligado ao select', () => {
    renderDialog();

    for (const name of [
      t.filterLabels.edition,
      t.filterLabels.level,
      t.filterLabels.school,
      t.filterLabels.class,
      t.filterLabels.damage,
      messages.conditions.filter,
    ]) {
      const label = screen.getByText(name, { selector: 'label' });
      expect(screen.getByRole('combobox', { name })).toHaveAttribute(
        'id',
        label.getAttribute('for'),
      );
    }
  });

  it('grimório vazio começa na edição de 2024', async () => {
    renderDialog();

    await waitFor(() => expect(lastQuery().edition).toBe('2024'));
    expect(screen.getByRole('combobox', { name: t.filterLabels.edition })).toHaveTextContent(
      t.editions['2024'],
    );
  });

  it('começa na edição da maioria das magias do grimório', async () => {
    renderDialog('', [
      'dnd5e:srd-5.1:spell:fireball',
      'dnd5e:srd-5.1:spell:shield',
      'dnd5e:srd-5.2:spell:light',
    ]);

    await waitFor(() => expect(lastQuery().edition).toBe('2014'));
  });

  // The same spell in two editions is two cards; learning one doesn't mark the other
  it('a magia aprendida numa edição não aparece aprendida na outra', async () => {
    api.get.mockImplementation(async (url: string) =>
      url.startsWith('/api/homebrew/')
        ? []
        : {
            data: [
              {
                id: 'dnd5e:srd-5.1:spell:fireball',
                edition: '2014',
                name: 'Fireball',
                level: 3,
                school: 'evocation',
                castingTime: 'action',
              },
              {
                id: 'dnd5e:srd-5.2:spell:fireball',
                edition: '2024',
                name: 'Fireball',
                level: 3,
                school: 'evocation',
                castingTime: 'action',
              },
            ],
            total: 2,
          },
    );
    renderDialog('', ['dnd5e:srd-5.1:spell:fireball']);

    const cards = await screen.findAllByRole('article', { name: /Fireball/ });
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByText(messages.characters.learnedBadge)).toBeInTheDocument();
    expect(within(cards[1]).queryByText(messages.characters.learnedBadge)).not.toBeInTheDocument();
  });

  it('sem classe do sistema, mostra todas', async () => {
    renderDialog('Artificer');

    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(lastQuery().class).toBeUndefined();
  });

  it('busca enquanto digita, sem Enter nem botão', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByRole('searchbox', { name: t.searchLabel }), 'fire');

    await waitFor(() => expect(lastQuery().search).toBe('fire'));
    expect(screen.queryByRole('button', { name: 'Search' })).not.toBeInTheDocument();
  });

  it('mostra o intervalo da página e volta à primeira ao mudar a busca', async () => {
    const user = userEvent.setup();
    renderDialog();

    expect(await screen.findByText('1–12 of 30 spells')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(await screen.findByText('13–24 of 30 spells')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: t.searchLabel }), 'x');
    await waitFor(() => expect(lastQuery()).toMatchObject({ search: 'x' }));
  });

  it('no celular, os filtros abrem por um botão que conta os ativos', async () => {
    const user = userEvent.setup();
    renderDialog('Wizard');

    const toggle = screen.getByRole('button', { name: 'Filters' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(panel).toHaveClass('max-sm:hidden');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(panel).not.toHaveClass('max-sm:hidden');
  });

  it('pré-carrega a próxima página, mas não depois da última', async () => {
    renderDialog();

    await waitFor(() => expect(queries()).toContainEqual(expect.objectContaining({ page: '1' })));
    // 30 spells, 12 per page: pages 0, 1 and 2; page 0 only prefetches page 1
    expect(queries().map((q) => q.page)).toEqual(['0', '1']);
  });

  it('no primeiro carregamento, mostra esqueletos e anuncia que está carregando', async () => {
    let respond: (value: unknown) => void = () => {};
    api.get.mockImplementationOnce(() => new Promise((resolve) => (respond = resolve)));
    renderDialog();

    expect(screen.getByRole('status')).toHaveTextContent(t.loading);
    expect(screen.queryByRole('article')).not.toBeInTheDocument();

    respond({ data: spells(12), total: 12 });
    expect(await screen.findAllByRole('article')).toHaveLength(12);
    expect(screen.getByRole('status')).toHaveTextContent('12 spells');
  });

  // 32px buttons a gap apart: on a touch screen their tap areas overlapped
  it('a paginação tem alvo de 44px no toque, e o rodapé quebra de linha no celular', async () => {
    renderDialog();

    const nav = await screen.findByRole('navigation', { name: t.paginationLabel });
    for (const button of within(nav).getAllByRole('button')) {
      expect(button).toHaveClass('pointer-coarse:size-11');
    }
    expect(nav.closest('footer')).toHaveClass('flex-wrap');
  });

  describe('Meu homebrew (M2)', () => {
    it('com a classe do personagem, só a magia homebrew associada a ela aparece', async () => {
      homebrew = [homebrewSpell('Wizard Bolt', ['wizard']), homebrewSpell('Loose Bolt', [])];
      renderDialog('Wizard');

      const section = await screen.findByRole('region', { name: messages.homebrew.addSection });
      await waitFor(() => expect(within(section).getAllByRole('article')).toHaveLength(1));
      expect(within(section).getByText('Wizard Bolt')).toBeInTheDocument();
      expect(within(section).queryByText('Loose Bolt')).not.toBeInTheDocument();
      // The spell without a class isn't on every class's list, and the person is told where it is
      expect(within(section).getByText(/1 of your spells doesn't match/)).toBeInTheDocument();
    });

    it('sem filtro de classe, a magia sem classe aparece também', async () => {
      homebrew = [homebrewSpell('Wizard Bolt', ['wizard']), homebrewSpell('Loose Bolt', [])];
      renderDialog();

      const section = await screen.findByRole('region', { name: messages.homebrew.addSection });
      await waitFor(() => expect(within(section).getAllByRole('article')).toHaveLength(2));
    });

    it.each(['2014', '2024'] as const)(
      'M3: numa ficha de %s, o SRD fica na edição dela e o homebrew das duas aparece',
      async (edition) => {
        const old = homebrewSpell('Old Bolt', [], '2014', 1);
        const fresh = homebrewSpell('New Bolt', [], '2024', 2);
        homebrew = [old, fresh];
        // Only homebrew learned: the keys name no edition, the sheet does
        renderDialog('', [old.id], edition);

        await waitFor(() => expect(lastQuery().edition).toBe(edition));
        const section = await screen.findByRole('region', { name: messages.homebrew.addSection });
        await waitFor(() => expect(within(section).getAllByRole('article')).toHaveLength(2));
        // Each card still says which rules it was written for
        expect(within(section).getByRole('article', { name: /Old Bolt/ })).toHaveTextContent(
          '2014',
        );
        expect(within(section).getByRole('article', { name: /New Bolt/ })).toHaveTextContent(
          '2024',
        );
        expect(within(section).queryByText(/match these filters/)).not.toBeInTheDocument();
      },
    );

    const status = () => screen.getByRole('status');

    it('a contagem diz as do SRD e as suas, não só as do SRD', async () => {
      homebrew = [homebrewSpell('Loose Bolt', [])];
      renderDialog();
      await waitFor(() => expect(status()).toHaveTextContent('30 SRD spells and 1 of your own'));
    });

    it('sem nenhuma do SRD, as suas não ficam ao lado de "nenhuma magia encontrada"', async () => {
      homebrew = [homebrewSpell('Loose Bolt', [])];
      const answer = api.get.getMockImplementation()!;
      api.get.mockImplementation(async (url: string) =>
        url.startsWith('/api/spells') ? { data: [], total: 0 } : answer(url),
      );
      renderDialog();

      expect(await screen.findByText(t.noSrdSpellsFound)).toBeInTheDocument();
      expect(screen.queryByText(t.noSpellsFound)).not.toBeInTheDocument();
      expect(status()).toHaveTextContent('0 SRD spells and 1 of your own');
    });

    it('o que a busca não acha não conta como escondido pelos filtros', async () => {
      homebrew = [
        homebrewSpell('Wizard Bolt', ['wizard'], '2024', 1),
        homebrewSpell('Cleric Bolt', ['cleric'], '2024', 2),
        homebrewSpell('Cleric Ward', ['cleric'], '2024', 3),
      ];
      renderDialog('Wizard');
      expect(await screen.findByText(/2 of your spells don't match/)).toBeInTheDocument();

      await userEvent.type(screen.getByRole('searchbox', { name: t.searchLabel }), 'bolt');
      expect(await screen.findByText(/1 of your spells doesn't match/)).toBeInTheDocument();

      await userEvent.type(screen.getByRole('searchbox', { name: t.searchLabel }), ' xyz');
      await waitFor(() =>
        expect(
          screen.queryByRole('region', { name: messages.homebrew.addSection }),
        ).not.toBeInTheDocument(),
      );
    });

    it('se as suas não carregam, diz isso em vez de calar', async () => {
      const answer = api.get.getMockImplementation()!;
      api.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/api/homebrew/')) throw new Error('down');
        return answer(url);
      });
      renderDialog();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        messages.homebrew.spells.loadError,
      );
      expect(await screen.findByText('Spell 0')).toBeInTheDocument();

      homebrew = [homebrewSpell('Loose Bolt', [])];
      api.get.mockImplementation(answer);
      await userEvent.click(screen.getByRole('button', { name: messages.homebrew.retry }));
      expect(await screen.findByText('Loose Bolt')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('enquanto a busca nova carrega, não anuncia o total da antiga', async () => {
      homebrew = [homebrewSpell('Loose Bolt', [])];
      renderDialog();
      await waitFor(() => expect(status()).toHaveTextContent('30 SRD spells and 1 of your own'));
      let open!: () => void;
      const gate = new Promise<void>((resolve) => (open = resolve));
      api.get.mockImplementation(() => gate.then(() => ({ data: [], total: 0 })));

      await userEvent.type(screen.getByRole('searchbox', { name: t.searchLabel }), 'bolt');
      await waitFor(() => expect(status()).toHaveTextContent(t.loading));
      open();
      await waitFor(() => expect(status()).toHaveTextContent('0 SRD spells and 1 of your own'));
    });

    it('se as do SRD não carregam, diz isso, não "nenhuma"', async () => {
      homebrew = [homebrewSpell('Loose Bolt', [])];
      const answer = api.get.getMockImplementation()!;
      api.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/api/spells')) throw new Error('down');
        return answer(url);
      });
      renderDialog();

      expect(await screen.findByText(t.loadError)).toHaveAttribute('role', 'alert');
      expect(screen.getByText('Loose Bolt')).toBeInTheDocument();
      expect(status()).toBeEmptyDOMElement();
      expect(screen.queryByText(t.noSrdSpellsFound)).not.toBeInTheDocument();

      api.get.mockImplementation(answer);
      await userEvent.click(screen.getByRole('button', { name: t.retry }));
      expect(await screen.findByText('Spell 0')).toBeInTheDocument();
      expect(screen.queryByText(t.loadError)).not.toBeInTheDocument();
    });

    describe('sem conexão', () => {
      const OFFLINE = messages.common.errors.common_error_offline;
      beforeEach(() => void onlineManager.setOnline(false));
      afterEach(() => void onlineManager.setOnline(true));

      it('ao abrir: diz que não carregou, não "nenhuma"; a lista vem quando a conexão volta', async () => {
        renderDialog();

        expect(await screen.findByText(OFFLINE)).toBeInTheDocument();
        expect(screen.queryByText(t.noSpellsFound)).not.toBeInTheDocument();

        act(() => onlineManager.setOnline(true));
        expect(await screen.findByText('Spell 0')).toBeInTheDocument();
        expect(screen.queryByText(OFFLINE)).not.toBeInTheDocument();
      });

      it('ao mudar a busca: não deixa a lista antiga como se fosse a nova', async () => {
        onlineManager.setOnline(true);
        renderDialog();
        await screen.findByText('Spell 0');
        act(() => onlineManager.setOnline(false));

        await userEvent.type(screen.getByLabelText(t.searchLabel), 'fire');

        expect(await screen.findByText(OFFLINE)).toBeInTheDocument();
        expect(screen.queryByText('Spell 0')).not.toBeInTheDocument();
        expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
      });

      it('numa página ainda não lida, dá para voltar às que já foram', async () => {
        onlineManager.setOnline(true);
        renderDialog();
        await screen.findByText('Spell 0');
        act(() => onlineManager.setOnline(false));

        await userEvent.click(screen.getByRole('button', { name: 'Page 3' }));
        expect(await screen.findByText(OFFLINE)).toBeInTheDocument();
        expect(screen.queryByText(/of 30 spells/)).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Page 1' }));
        expect(await screen.findByText('Spell 0')).toBeInTheDocument();
        expect(screen.getByText('1–12 of 30 spells')).toBeInTheDocument();
      });
    });

    it('com o nível estragado, não entra no filtro de truques', async () => {
      const broken = homebrewSpell('Broken Bolt', []);
      homebrew = [
        {
          ...broken,
          level: 0,
          homebrew: { ...broken.homebrew!, invalid: true, levelUnknown: true },
        },
      ];
      renderDialog();
      expect(await screen.findByRole('article', { name: /Broken Bolt/ })).toHaveTextContent(
        messages.characters.levelUnknown,
      );

      await userEvent.click(screen.getByRole('combobox', { name: t.filterLabels.level }));
      await userEvent.click(screen.getByRole('option', { name: messages.characters.cantrip }));
      await waitFor(() =>
        expect(screen.queryByRole('article', { name: /Broken Bolt/ })).not.toBeInTheDocument(),
      );
    });

    it('M3: a classe continua filtrando o homebrew da outra edição', async () => {
      homebrew = [
        homebrewSpell('Old Wizard Bolt', ['wizard'], '2014', 1),
        homebrewSpell('Old Cleric Bolt', ['cleric'], '2014', 2),
      ];
      renderDialog('Wizard', [], '2024');

      const section = await screen.findByRole('region', { name: messages.homebrew.addSection });
      await waitFor(() => expect(within(section).getAllByRole('article')).toHaveLength(1));
      expect(within(section).getByText('Old Wizard Bolt')).toBeInTheDocument();
      expect(within(section).getByText(/1 of your spells doesn't match/)).toBeInTheDocument();
    });

    it('sem magia homebrew, a seção não aparece', async () => {
      renderDialog();
      await screen.findAllByRole('article');
      expect(
        screen.queryByRole('region', { name: messages.homebrew.addSection }),
      ).not.toBeInTheDocument();
    });
  });
});

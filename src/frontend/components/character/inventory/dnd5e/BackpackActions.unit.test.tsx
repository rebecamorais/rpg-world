import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { renderWithProviders } from '@tests/helpers/render';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { rpgWorldApi } from '@client';

import { PartyChest } from '@frontend/components/party/PartyChestPage';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import type { SavedAction } from '@shared/systems/dnd5e/actions/saved-actions';
import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import { Backpack } from '../Backpack';

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() }),
}));
vi.mock('@client', () => ({
  rpgWorldApi: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock('next/navigation', () => ({ useParams: () => ({}) }));

const api = vi.mocked(rpgWorldApi);

const item = (over: Partial<ItemDto> & Pick<ItemDto, 'id' | 'name'>): ItemDto => ({
  key: `dnd5e:srd-5.2:item:${over.id}`,
  edition: '2024',
  category: 'gear',
  description: null,
  value: null,
  weight: null,
  strength: null,
  stealthDisadvantage: false,
  ac: null,
  damage: null,
  versatile: null,
  properties: [],
  range: null,
  magic: false,
  untranslated: false,
  ...over,
});

const DAGGER = item({
  id: 'dagger',
  name: 'Dagger',
  category: 'weapon',
  damage: { dice: '1d4', type: 'piercing' },
  properties: ['F', 'L', 'T'],
  range: '20/60',
});
const SHIELD = item({ id: 'shield', name: 'Shield', category: 'shield', ac: 2 });
const ROPE = item({ id: 'rope', name: 'Rope' });
const HANDAXE = item({ id: 'handaxe', name: 'Handaxe', category: 'weapon' });
const CATALOG = [DAGGER, SHIELD, ROPE, HANDAXE];

const MELEE = `gen:${DAGGER.key}:melee`;
const THROWN = `gen:${DAGGER.key}:thrown`;

const entry = (id: string, ref: ItemDto, equipped = false) => ({
  id,
  containerId: 'bag1',
  ref: ref.key,
  quantity: 1,
  equipped,
  item: ref,
});

const serve = (items: ReturnType<typeof entry>[]) => async (url: string) =>
  url.startsWith('/api/items')
    ? CATALOG
    : url.startsWith('/api/conditions')
      ? []
      : {
          containers: [
            { id: 'pouch1', kind: 'coin_pouch', name: null, position: 0, coins: {} },
            { id: 'bag1', kind: 'backpack', name: null, position: 1, coins: {} },
          ],
          items,
        };

const sheet = (fields: Partial<DnD5eCharacter> = {}) =>
  ({ ...createDnD5eCharacter('owner', 'Thor'), id: 'c1', ...fields }) as DnD5eCharacter;

function renderBackpack(items: ReturnType<typeof entry>[], character = sheet()) {
  api.get.mockImplementation(serve(items));
  return renderWithCharacter(<Backpack />, character);
}

/** Opens an item's details in the list. */
const open = async (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(await screen.findByRole('button', { name: `Details for ${name}` }));

describe('Mochila: equipar e ações (#365)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    api.patch.mockResolvedValue({ equipped: true });
    api.delete.mockResolvedValue(undefined);
  });

  describe('equipar', () => {
    it('uma arma se equipa nos detalhes; salva na hora e a linha mostra o selo', async () => {
      const user = userEvent.setup();
      renderBackpack([entry('e1', DAGGER)]);
      await open(user, 'Dagger');

      const toggle = screen.getByRole('button', { name: 'Equip Dagger' });
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
      await user.click(toggle);

      expect(api.patch).toHaveBeenCalledWith('/api/characters/c1/inventory/items/e1', {
        equipped: true,
      });
    });

    it('a pilha equipada mostra o selo na linha e o botão marcado', async () => {
      const user = userEvent.setup();
      renderBackpack([entry('e1', DAGGER, true)]);
      await open(user, 'Dagger');

      // Beside the details button, not inside it: its visible text must stay within its name
      const details = screen.getByRole('button', { name: 'Details for Dagger' });
      expect(within(details).queryByText('Equipped')).not.toBeInTheDocument();
      expect(within(details.parentElement!).getByText('Equipped')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Equip Dagger' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('escudo se equipa; corda não', async () => {
      const user = userEvent.setup();
      renderBackpack([entry('e1', SHIELD), entry('e2', ROPE)]);
      await open(user, 'Shield');
      await open(user, 'Rope');

      expect(screen.getByRole('button', { name: 'Equip Shield' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Equip Rope' })).toBeNull();
      // Only a weapon has actions
      expect(screen.queryByRole('region', { name: 'Actions' })).toBeNull();
    });

    it('no baú da mesa não há equipar', async () => {
      const user = userEvent.setup();
      api.get.mockImplementation(serve([entry('e1', DAGGER)]));
      renderWithProviders(<PartyChest partyId="p1" />);
      await open(user, 'Dagger');

      expect(screen.queryByRole('button', { name: 'Equip Dagger' })).toBeNull();
      expect(screen.queryByText('Actions')).toBeNull();
    });

    it('desfazer a remoção devolve a pilha equipada', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue(entry('e9', DAGGER, true));
      renderBackpack([entry('e1', DAGGER, true)]);

      await user.click(await screen.findByRole('button', { name: 'Remove Dagger' }));
      await waitFor(() => expect(toast).toHaveBeenCalled());
      const [, options] = vi.mocked(toast).mock.calls[0] as unknown as [
        string,
        { action: { onClick: () => void } },
      ];
      options.action.onClick();

      await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith('/api/characters/c1/inventory/items?locale=en', {
          ref: DAGGER.key,
          containerId: 'bag1',
          quantity: 1,
          key: expect.any(String),
          equipped: true,
        }),
      );
    });
  });

  describe('ações da arma', () => {
    it('lista as geradas (corpo a corpo e arremesso) com as fórmulas padrão; PROF só com proficiência', async () => {
      const user = userEvent.setup();
      renderBackpack([entry('e1', DAGGER, true)]);
      await open(user, 'Dagger');

      const actions = screen.getByRole('region', { name: 'Actions' });
      expect(within(actions).getByText('Dagger (melee)')).toBeInTheDocument();
      expect(within(actions).getByText('Dagger (thrown)')).toBeInTheDocument();
      // No class: no weapon proficiency
      expect(within(actions).getAllByText('1d20 + STR')).toHaveLength(2);
      expect(within(actions).getAllByText('Not proficient with this weapon.')).toHaveLength(2);
      expect(within(actions).queryByText(/only while the item is equipped/)).toBeNull();
    });

    it('com proficiência na arma, o acerto soma PROF', async () => {
      const user = userEvent.setup();
      renderBackpack(
        [entry('e1', DAGGER, true)],
        sheet({ proficiencies: { weapons: { added: ['dagger'] } } }),
      );
      await open(user, 'Dagger');

      expect(screen.getAllByText('1d20 + PROF + STR')).toHaveLength(2);
    });

    it('desequipada, avisa que só entra na Batalha equipada', async () => {
      const user = userEvent.setup();
      renderBackpack([entry('e1', DAGGER)]);
      await open(user, 'Dagger');

      expect(screen.getByText('Shown in battle only while the item is equipped.')).toBeVisible();
    });

    it('ajustar copia a fórmula padrão e grava uma salva que substitui a gerada', async () => {
      const user = userEvent.setup();
      const { draft } = renderBackpack([entry('e1', DAGGER, true)]);
      await open(user, 'Dagger');

      await user.click(screen.getByRole('button', { name: 'Adjust Dagger (melee)' }));
      const dialog = await screen.findByRole('dialog', { name: 'Adjust action' });
      expect(within(dialog).getByLabelText('Attack')).toHaveValue('1d20 + STR');
      const name = within(dialog).getByLabelText('Name');
      await user.clear(name);
      await user.type(name, 'Poisoned dagger');
      const damage = within(dialog).getByLabelText('Damage formula 1');
      await user.clear(damage);
      await user.type(damage, '1d4 + str + 1d6');
      await user.click(within(dialog).getByRole('button', { name: 'Done' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(draft().actions).toEqual([
        {
          id: expect.any(String),
          name: 'Poisoned dagger',
          itemRef: DAGGER.key,
          replaces: MELEE,
          attack: { v: 1, formula: '1d20 + STR' },
          damage: [{ v: 1, formula: '1d4 + STR + 1d6', type: 'piercing' }],
        },
      ]);
      expect(screen.getByText(/replaced by Poisoned dagger/)).toBeInTheDocument();
      expect(screen.getByText('Poisoned dagger')).toBeInTheDocument();
    });

    it('fórmula com tag desconhecida mostra o erro e não grava', async () => {
      const user = userEvent.setup();
      const { draft } = renderBackpack([entry('e1', DAGGER, true)]);
      await open(user, 'Dagger');

      await user.click(
        within(screen.getByRole('region', { name: 'Actions' })).getByRole('button', {
          name: 'New action',
        }),
      );
      const dialog = await screen.findByRole('dialog', { name: 'New action' });
      await user.type(within(dialog).getByLabelText('Name'), 'Strange');
      const attack = within(dialog).getByLabelText('Attack');
      await user.clear(attack);
      await user.type(attack, '1d20 + FOO');
      await user.click(within(dialog).getByRole('button', { name: 'Done' }));

      expect(
        within(dialog).getByText("The formula has a tag the sheet doesn't know."),
      ).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(draft().actions).toBeUndefined();
    });

    it('acerto sem 1d20 é recusado', async () => {
      const user = userEvent.setup();
      const { draft } = renderBackpack([entry('e1', DAGGER, true)]);
      await open(user, 'Dagger');

      await user.click(
        within(screen.getByRole('region', { name: 'Actions' })).getByRole('button', {
          name: 'New action',
        }),
      );
      const dialog = await screen.findByRole('dialog', { name: 'New action' });
      await user.type(within(dialog).getByLabelText('Name'), 'No d20');
      const attack = within(dialog).getByLabelText('Attack');
      await user.clear(attack);
      await user.type(attack, '1d6 + STR');
      await user.click(within(dialog).getByRole('button', { name: 'Done' }));

      expect(within(dialog).getByText('The attack needs exactly one 1d20.')).toBeInTheDocument();
      expect(draft().actions).toBeUndefined();
    });

    it('várias ações por arma: uma nova fica ligada à arma, sem substituir', async () => {
      const user = userEvent.setup();
      const { draft } = renderBackpack([entry('e1', DAGGER, true)]);
      await open(user, 'Dagger');

      await user.click(
        within(screen.getByRole('region', { name: 'Actions' })).getByRole('button', {
          name: 'New action',
        }),
      );
      const dialog = await screen.findByRole('dialog', { name: 'New action' });
      await user.type(within(dialog).getByLabelText('Name'), 'Sneak attack');
      await user.click(within(dialog).getByRole('button', { name: 'Done' }));

      await waitFor(() => expect(draft().actions).toHaveLength(1));
      expect(draft().actions![0]).toMatchObject({ name: 'Sneak attack', itemRef: DAGGER.key });
      expect(draft().actions![0].replaces).toBeUndefined();
      expect(screen.getByText('Dagger (melee)')).toBeInTheDocument();
    });

    it('ocultar e mostrar uma gerada', async () => {
      const user = userEvent.setup();
      const { draft } = renderBackpack([entry('e1', DAGGER, true)]);
      await open(user, 'Dagger');

      await user.click(screen.getByRole('button', { name: 'Hide Dagger (thrown)' }));
      expect(draft().hiddenActions).toEqual([THROWN]);
      await user.click(screen.getByRole('button', { name: 'Show Dagger (thrown)' }));
      expect(draft().hiddenActions).toEqual([]);
    });
  });

  describe('ações sem item', () => {
    const lost: SavedAction = {
      id: '0b8f6a52-3c1d-4e7a-8d2b-5a9c7e1f4b30',
      name: 'Old axe',
      itemRef: 'dnd5e:srd-5.2:item:handaxe',
      damage: [{ v: 1, formula: '1d6 + STR', type: 'slashing' }],
    };
    const unarmed: SavedAction = {
      id: '2d0b8c74-5e3f-4a9c-8f4d-7c1e9a3b6d52',
      name: 'Unarmed Strike',
      attack: { v: 1, formula: '1d20 + PROF + STR' },
    };
    const gone: SavedAction = {
      id: '1c9a7b63-4d2e-4f8b-9e3c-6b0d8f2a5c41',
      name: 'Vanished blade',
      itemRef: 'dnd5e:srd-5.2:item:gone',
      attack: { v: 1, formula: '1d20 + DEX' },
    };

    it('lista as salvas sem item, as de item fora da mochila e as de item desconhecido', async () => {
      renderBackpack([entry('e1', DAGGER, true)], sheet({ actions: [lost, unarmed, gone] }));

      expect(
        await screen.findByRole('heading', { name: 'Actions without an item' }),
      ).toBeInTheDocument();
      await waitFor(() => expect(screen.getByText('Old axe')).toBeInTheDocument());
      expect(screen.getByText('Unarmed Strike')).toBeInTheDocument();
      expect(screen.getByText('The item is not in the backpack.')).toBeInTheDocument();
      expect(screen.getByText('Unknown item.')).toBeInTheDocument();
    });

    it('a ação de uma arma homebrew que está na mochila não aparece como item desconhecido', async () => {
      // The catalog has no homebrew: the item comes with the backpack's own entry
      const blade = item({
        id: 'moonblade',
        key: 'dnd5e:homebrew:item:00000000-0000-4000-8000-000000000001',
        name: 'Moonblade',
        category: 'weapon',
      });
      renderBackpack(
        [entry('e1', blade), entry('e2', ROPE)],
        sheet({
          actions: [
            { id: 'a1', name: 'Moon slash', itemRef: blade.key },
            { id: 'a2', name: 'Gone', itemRef: 'dnd5e:srd-5.2:item:gone' },
          ] as SavedAction[],
        }),
      );

      // Said once, for the other one: the catalog has arrived
      expect(await screen.findAllByText('Unknown item.')).toHaveLength(1);
      expect(screen.getByText('Gone')).toBeInTheDocument();
      expect(screen.queryByText('Moon slash')).not.toBeInTheDocument();
    });

    it('apagar tira só aquela ação do rascunho', async () => {
      const user = userEvent.setup();
      const { draft } = renderBackpack([], sheet({ actions: [lost, unarmed] }));

      await user.click(await screen.findByRole('button', { name: 'Delete Old axe' }));
      expect(draft().actions).toEqual([unarmed]);
    });

    it('sem nenhuma: diz isso, e cria uma ação sem item', async () => {
      const user = userEvent.setup();
      const { draft } = renderBackpack([]);

      expect(await screen.findByText('No actions without an item.')).toBeInTheDocument();
      const cards = screen.getAllByRole('button', { name: 'New action' });
      await user.click(cards[cards.length - 1]);
      const dialog = await screen.findByRole('dialog', { name: 'New action' });
      await user.type(within(dialog).getByLabelText('Name'), 'Unarmed Strike');
      await user.click(within(dialog).getByRole('button', { name: 'Done' }));

      await waitFor(() =>
        expect(draft().actions).toEqual([
          {
            id: expect.any(String),
            name: 'Unarmed Strike',
            attack: { v: 1, formula: '1d20 + PROF + STR' },
          },
        ]),
      );
    });

    it('fechar com algo escrito pergunta antes; sem mudança, fecha direto', async () => {
      const user = userEvent.setup();
      const { draft } = renderBackpack([], sheet({ actions: [unarmed] }));
      await user.click(await screen.findByRole('button', { name: 'Adjust Unarmed Strike' }));
      const dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByLabelText('Attack'), ' + 2');
      await user.keyboard('{Escape}');

      const question = await screen.findByRole('alertdialog', { name: 'Discard your changes?' });
      await user.click(within(question).getByRole('button', { name: 'Cancel' }));
      expect(within(dialog).getByLabelText('Attack')).toHaveValue('1d20 + PROF + STR + 2');

      await user.keyboard('{Escape}');
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard' }),
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(draft().actions).toEqual([unarmed]);

      await user.click(screen.getByRole('button', { name: 'Adjust Unarmed Strike' }));
      await screen.findByRole('dialog');
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    it('marcar como Ataque Desarmado grava unarmed; desmarcar tira', async () => {
      const user = userEvent.setup();
      const { draft } = renderBackpack([], sheet({ actions: [unarmed] }));

      await user.click(await screen.findByRole('button', { name: 'Adjust Unarmed Strike' }));
      let dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('checkbox', { name: /Unarmed Strike/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Done' }));
      await waitFor(() => expect(draft().actions).toEqual([{ ...unarmed, unarmed: true }]));

      await user.click(screen.getByRole('button', { name: 'Adjust Unarmed Strike' }));
      dialog = await screen.findByRole('dialog');
      const box = within(dialog).getByRole('checkbox', { name: /Unarmed Strike/ });
      expect(box).toBeChecked();
      await user.click(box);
      await user.click(within(dialog).getByRole('button', { name: 'Done' }));
      await waitFor(() => expect(draft().actions).toEqual([unarmed]));
    });

    it('ação de item fora da mochila não oferece Ataque Desarmado', async () => {
      const user = userEvent.setup();
      renderBackpack([], sheet({ actions: [lost] }));

      await user.click(await screen.findByRole('button', { name: 'Adjust Old axe' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument();
    });
  });
});

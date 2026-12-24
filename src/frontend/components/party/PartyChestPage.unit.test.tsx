import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { rpgWorldApi } from '@client';

import type { InventoryDto } from '@backend/contexts/characters/domain/repository/inventory.repo';
import type { PartyView } from '@backend/contexts/parties/domain/PartyView';

import { PartyChestPage } from './PartyChestPage';

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock('@client', () => ({
  rpgWorldApi: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const hook = { party: null as PartyView | null, isLoading: false };
vi.mock('@frontend/hooks/useParty', () => ({ useParty: () => hook }));

const api = vi.mocked(rpgWorldApi);
const t = messages.parties.chest;
const gold = messages.characters.coins.gp.name;
const chest: InventoryDto = {
  containers: [
    {
      id: 'chest',
      kind: 'party_chest',
      name: null,
      position: 0,
      coins: { cp: 0, sp: 0, ep: 0, gp: 30, pp: 0 },
    },
  ],
  items: [],
};

describe('PartyChestPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hook.party = { id: 'party-1', name: 'A Torre de Vidro', role: 'player' } as PartyView;
    api.get.mockImplementation(async (url: string) => (url.startsWith('/api/items') ? [] : chest));
  });

  it('mostra as moedas e o baú da party, lidos da rota do baú', async () => {
    renderWithProviders(<PartyChestPage partyId="party-1" />);

    expect(screen.getByRole('heading', { level: 1, name: 'A Torre de Vidro' })).toBeVisible();
    expect(screen.getByText(t.coinsTitle)).toBeVisible();
    expect(screen.getByText(t.itemsTitle)).toBeVisible();
    expect(await screen.findByText(t.empty)).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText(gold)).toHaveValue('30'));
    expect(api.get).toHaveBeenCalledWith('/api/parties/party-1/chest?locale=en');
  });

  it('o jogador muda as moedas do baú', async () => {
    renderWithProviders(<PartyChestPage partyId="party-1" />);
    await waitFor(() => expect(screen.getByLabelText(gold)).toHaveValue('30'));

    const input = screen.getByLabelText(gold);
    await userEvent.clear(input);
    await userEvent.type(input, '45');
    await userEvent.tab();

    await waitFor(() =>
      // The typed number is the final value, sent with what the screen showed: if the GM changed
      // the chest meanwhile, the server refuses it instead of adding to an old screen
      expect(api.patch).toHaveBeenCalledWith('/api/parties/party-1/chest/coins', {
        containerId: 'chest',
        coins: { gp: 45 },
        expected: { gp: 30 },
        key: expect.any(String),
      }),
    );
  });

  it('receber no baú continua somando', async () => {
    renderWithProviders(<PartyChestPage partyId="party-1" />);
    const receive = screen.getByRole('button', { name: messages.characters.coins.receive });
    await waitFor(() => expect(receive).toBeEnabled());

    await userEvent.click(receive);
    const dialog = await screen.findByRole('dialog');
    const amount = within(dialog).getByLabelText(messages.characters.coins.amount);
    await userEvent.clear(amount);
    await userEvent.type(amount, '5');
    await userEvent.click(
      within(dialog).getByRole('button', { name: messages.characters.coins.confirm }),
    );

    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/api/parties/party-1/chest/coins', {
        containerId: 'chest',
        delta: { gp: 5 },
        key: expect.any(String),
      }),
    );
  });

  // Not only behind the titles' hint icon: whoever opens the chest sees it is everyone's
  it('diz à vista que o baú é compartilhado com a mesa', () => {
    renderWithProviders(<PartyChestPage partyId="party-1" />);

    expect(screen.getByText(t.shared)).toBeVisible();
  });

  it('os diálogos de moedas e de itens abrem fora de uma ficha', async () => {
    renderWithProviders(<PartyChestPage partyId="party-1" />);
    const receive = screen.getByRole('button', { name: messages.characters.coins.receive });
    await waitFor(() => expect(receive).toBeEnabled());

    await userEvent.click(receive);
    expect(await screen.findByRole('dialog')).toBeVisible();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(screen.getByRole('button', { name: messages.characters.addItem }));
    expect(
      await screen.findByRole('dialog', { name: messages.characters.inventory.add.title }),
    ).toBeVisible();
  });

  // The chest has no pouch: its dialog names the chest, not the character's pouch
  it('o diálogo de receber fala do baú, não da algibeira', async () => {
    renderWithProviders(<PartyChestPage partyId="party-1" />);
    const receive = screen.getByRole('button', { name: messages.characters.coins.receive });
    await waitFor(() => expect(receive).toBeEnabled());

    await userEvent.click(receive);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(t.coinsReceiveDescription);
    expect(dialog).toHaveTextContent(t.coinsAfter);
    expect(dialog).not.toHaveTextContent(messages.characters.coins.after);
    expect(dialog).not.toHaveTextContent(messages.characters.coins.receiveDescription);
  });

  it('pagar mais do que o baú tem mostra o baú de agora, não a algibeira', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PartyChestPage partyId="party-1" />);
    const payButton = screen.getByRole('button', { name: messages.characters.coins.pay });
    await waitFor(() => expect(payButton).toBeEnabled());

    await user.click(payButton);
    const dialog = await screen.findByRole('dialog');
    const amount = within(dialog).getByLabelText(messages.characters.coins.amount);
    await user.clear(amount);
    await user.type(amount, '50');

    expect(within(dialog).getByRole('alert')).toBeVisible();
    expect(dialog).toHaveTextContent(t.coinsNow);
    expect(dialog).not.toHaveTextContent(messages.characters.coins.now);
  });

  it('mesa que a pessoa não vê: não encontrada', () => {
    hook.party = null;
    renderWithProviders(<PartyChestPage partyId="party-1" />);

    expect(screen.getByText(messages.parties.page.notFoundTitle)).toBeVisible();
    expect(within(document.body).queryByText(t.coinsTitle)).not.toBeInTheDocument();
  });
});

describe('PartyChestPage: algo não carrega', () => {
  beforeEach(() => vi.clearAllMocks());

  it('a mesa que falha não é "não encontrada"', async () => {
    const refetch = vi.fn();
    Object.assign(hook, { party: null, failed: true, refetch });
    renderWithProviders(<PartyChestPage partyId="party-1" />);

    expect(screen.getByRole('alert')).toHaveTextContent(messages.parties.page.loadError);
    await userEvent.click(screen.getByRole('button', { name: messages.common.retry }));
    expect(refetch).toHaveBeenCalledOnce();
    Object.assign(hook, { failed: false });
  });

  it('o baú que falha não aparece vazio nem com zero moedas', async () => {
    hook.party = { id: 'party-1', name: 'A Torre de Vidro', role: 'player' } as PartyView;
    api.get.mockRejectedValue(new Error('down'));
    renderWithProviders(<PartyChestPage partyId="party-1" />);

    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
    // Each button says what it retries
    expect(
      screen.getByRole('button', { name: messages.characters.coins.retry }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: messages.characters.inventory.retry }),
    ).toBeInTheDocument();
    expect(screen.queryByText(t.empty)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(gold)).not.toBeInTheDocument();
  });
});

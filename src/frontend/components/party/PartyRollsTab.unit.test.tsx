import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APIError, rpgWorldApi } from '@client';

import { UserProvider } from '@frontend/context/UserContext';
import { historyKey } from '@frontend/lib/rolls/roll-history';

import type { PartyView } from '@backend/contexts/parties/domain/PartyView';

import { PartyFrame } from './PartyFrame';
import { PartyRollsTab } from './PartyRollsTab';

const channel = vi.hoisted(() => ({ onRoll: null as null | ((roll: unknown) => void) }));
vi.mock('@frontend/demo/DemoContext', () => ({ useDemo: () => ({ isDemo: false }) }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/parties/p1/rolls',
  useParams: () => ({ partyId: 'p1' }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@client', async (original) => ({
  ...(await original<typeof import('@client')>()),
  rpgWorldApi: { get: vi.fn(), post: vi.fn() },
}));
vi.mock('@frontend/hooks/usePartyChannel', () => ({
  usePartyChannel: (_: string, { onRoll }: { onRoll: (roll: unknown) => void }) => {
    channel.onRoll = onRoll;
    return { live: true };
  },
}));
vi.mock('@frontend/hooks/useEncounter', () => ({ useEncounter: () => ({ encounter: null }) }));
vi.mock('@frontend/hooks/useItems', () => ({ useItems: () => ({ byKey: new Map() }) }));
vi.mock('@frontend/hooks/useConditions', () => ({
  useConditions: () => ({ byKey: new Map(), list: [], isLoading: false }),
}));
vi.mock('@frontend/components/combat/useYourTurnToast', () => ({ useYourTurnToast: () => {} }));
vi.mock('@frontend/components/party/PartyPage', () => ({
  MyPartyMenu: () => null,
  PartyNotFound: () => null,
}));

const t = messages.rolls;
const party = (role: PartyView['role']) =>
  ({
    id: 'p1',
    name: 'Thursday',
    role,
    hasGm: true,
    people: [{ userId: 'gm', username: 'gm-user', status: 'gm' }],
    roster: [{ characterId: 'c1', ownerId: 'ana', name: 'Arani', level: 1, class: 'DRUID' }],
    myCharacterIds: [],
  }) as unknown as PartyView;

const rolled = (over: object = {}) => ({
  rollId: 'r1',
  actorId: 'gm',
  characterId: null,
  target: 'party:p1',
  hidden: false,
  what: 'free:1d20',
  type: 'free',
  mode: 'normal',
  parts: [{ kind: 'dice', sign: 1, count: 1, faces: 20, rolls: [12], subtotal: 12 }],
  total: 12,
  displayTotal: 12,
  warnings: [],
  published: true,
  ...over,
});
const secret = (over: object = {}) =>
  rolled({
    hidden: true,
    published: false,
    receipt: { token: 'signed', until: Date.now() + 60_000 },
    ...over,
  });

const api = vi.mocked(rpgWorldApi);
const posts = (path: string) =>
  api.post.mock.calls.filter(([url]) => url === path).map(([, body]) => body);
/** What the two routes answer. */
const answers = (
  roll: object,
  reveal: () => Promise<unknown> = async () => ({ published: true }),
) =>
  api.post.mockImplementation((url) =>
    url === '/api/rolls' ? Promise.resolve(roll) : (reveal() as Promise<never>),
  );

async function open(role: PartyView['role'] = 'gm') {
  api.get.mockImplementation(async (url) =>
    url.startsWith('/api/characters') ? [{ id: 'n1', name: 'Goblin', class: null }] : party(role),
  );
  const view = renderWithProviders(
    <UserProvider user={{ id: 'gm', email: 'gm@example.com' }}>
      <PartyFrame partyId="p1">
        <PartyRollsTab partyId="p1" />
      </PartyFrame>
    </UserProvider>,
  );
  await screen.findAllByRole('navigation');
  return view;
}
const hidden = () => screen.getByRole('checkbox', { name: /^Hidden/ });
const d20 = () => screen.getByRole('button', { name: /^d20, roll/ });
const shown = () => screen.findByTestId('roll-total', {}, { timeout: 2000 });
const reveal = () => screen.findByRole('button', { name: /^Reveal the total/ });
const stored = () =>
  (JSON.parse(localStorage.getItem(historyKey('gm')) ?? '{"entries":[]}') as { entries: object[] })
    .entries;

describe('PartyRollsTab', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('antes da primeira rolagem, o painel pede um dado, não um número', async () => {
    await open();
    const panel = screen.getByTestId('roll-panel');
    expect(within(panel).getByText(t.panel.idleDice)).toBeInTheDocument();
    expect(within(panel).queryByText(t.panel.idle)).not.toBeInTheDocument();
  });

  it('começa aberta: a rolagem vai à mesa, e o botão diz isso', async () => {
    answers(rolled());
    await open();
    expect(hidden()).not.toBeChecked();
    expect(d20()).toHaveAccessibleName('d20, roll for Thursday');
    await userEvent.click(d20());
    await shown();
    expect(posts('/api/rolls')[0]).toEqual({
      target: 'party:p1',
      what: 'free:1d20',
      mode: 'normal',
      requestId: expect.any(String),
    });
    expect(screen.queryByText(t.result.hidden)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reveal/ })).not.toBeInTheDocument();
  });

  it('escondida: só o mestre vê, e revela o total uma vez', async () => {
    answers(secret());
    await open();
    await userEvent.click(hidden());
    expect(d20()).toHaveAccessibleName('d20, roll hidden');
    await userEvent.click(d20());
    await shown();
    expect(posts('/api/rolls')[0]).toMatchObject({ hidden: true });
    expect(screen.getByText(t.result.hidden)).toBeInTheDocument();
    expect(screen.queryByText(t.result.notPublished)).not.toBeInTheDocument();

    await userEvent.click(await reveal());
    const done = await screen.findByText(t.hidden.revealed);
    expect(posts('/api/parties/p1/rolls/reveal')).toEqual([{ receipt: 'signed' }]);
    expect(screen.queryByText(t.result.hidden)).not.toBeInTheDocument();
    // The button took the focus away with it
    expect(done).toHaveFocus();
    expect(screen.queryByRole('button', { name: /^Reveal/ })).not.toBeInTheDocument();
    expect(stored()).toEqual([expect.objectContaining({ id: 'r1', revealed: true })]);
  });

  it('a escolha fica para a próxima vez nesta mesa', async () => {
    const { unmount } = await open();
    await userEvent.click(hidden());
    unmount();
    await open();
    expect(hidden()).toBeChecked();
  });

  it('sem confirmação o botão fica; recusada, diz por quê', async () => {
    answers(secret(), async () => ({ published: false }));
    await open();
    await userEvent.click(hidden());
    await userEvent.click(d20());
    await shown();
    await userEvent.click(await reveal());
    expect(await screen.findByRole('alert')).toHaveTextContent(t.hidden.unconfirmed);

    const code = 'roll_error_receipt_expired';
    answers(secret(), () => Promise.reject(new APIError(code, 400, { error: code })));
    await userEvent.click(await reveal());
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(messages.common.errors[code]),
    );
    expect(stored()[0]).not.toHaveProperty('revealed');
  });

  it('sem recibo não há o que revelar', async () => {
    answers(secret({ receipt: undefined }));
    await open();
    await userEvent.click(hidden());
    await userEvent.click(d20());
    await shown();
    expect(screen.getByText(t.result.hidden)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reveal/ })).not.toBeInTheDocument();
  });

  it('a de antes se revela pelo histórico', async () => {
    answers(secret());
    await open();
    await userEvent.click(hidden());
    await userEvent.click(d20());
    await shown();
    answers(secret({ rollId: 'r2', what: 'free:1d6', displayTotal: 4 }));
    await userEvent.click(screen.getByRole('button', { name: /^d6, roll/ }));
    const history = await screen.findByTestId('roll-history');
    const [row] = within(history).getAllByRole('listitem');
    expect(row).toHaveTextContent(`${t.history.you} · ${t.history.hidden}`);
    const button = within(row).getByRole('button', { name: 'Reveal the total: 1d20, 12' });
    await userEvent.click(button);
    expect(await within(row).findByText(t.hidden.revealedShort)).toBeInTheDocument();
  });

  it('a escondida de outra mesa não se revela daqui', async () => {
    const other = { id: 'o1', at: Date.now(), origin: 'own', local: false, hidden: true, who: {} };
    const roll = { what: 'free:1d20', type: 'free', mode: 'normal', parts: [], total: 9 };
    const receipt = { token: 'signed', until: Date.now() + 60_000 };
    const entry = { ...other, ...roll, displayTotal: 9, partyId: 'OTHER', receipt };
    localStorage.setItem(historyKey('gm'), JSON.stringify({ v: 1, entries: [entry] }));
    await open();
    const row = within(await screen.findByTestId('roll-history')).getByRole('listitem');
    expect(row).toHaveTextContent(t.history.hidden);
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
  });

  it('resposta perdida de uma escondida: diz que a mesa não viu nada', async () => {
    api.post.mockRejectedValue(new TypeError('Failed to fetch'));
    await open();
    await userEvent.click(hidden());
    api.get.mockRejectedValue(new TypeError('Failed to fetch'));
    await userEvent.click(d20());
    expect(await screen.findByRole('alert')).toHaveTextContent(t.result.unknownHidden);
  });

  it('uma tag sem ficha é recusada antes de enviar', async () => {
    await open();
    await userEvent.type(screen.getByRole('textbox'), '1d20 + DEX{Enter}');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('rola pelos personagens: cada um leva à sua Batalha, já nesta mesa', async () => {
    await open();
    expect(await screen.findByRole('link', { name: 'Arani' })).toHaveAttribute(
      'href',
      '/parties/p1/characters/c1/battle',
    );
    expect(await screen.findByRole('link', { name: 'Goblin' })).toHaveAttribute(
      'href',
      '/system/dnd5e/character/n1/battle?party=p1',
    );
  });

  it('o jogador na mesa: sem aba de rolagens, mas o total revelado entra no histórico, uma vez', async () => {
    await open('player');
    expect(screen.queryByRole('link', { name: messages.parties.tabs.rolls })).toBeNull();
    expect(screen.queryByTestId('party-rolls')).not.toBeInTheDocument();
    const event = { rollId: 'r9', revealed: true, displayTotal: 21 };
    act(() => channel.onRoll!(event));
    act(() => channel.onRoll!(event));
    expect(stored()).toEqual([
      expect.objectContaining({
        id: 'r9',
        origin: 'party',
        who: { gm: true },
        what: 'revealed',
        displayTotal: 21,
        parts: [],
      }),
    ]);
  });
});

describe('PartyRollsTab: os NPCs não carregam', () => {
  beforeEach(() => vi.resetAllMocks());

  it('diz isso, deixa tentar de novo e os jogadores seguem lá', async () => {
    let down = true;
    api.get.mockImplementation(async (url) => {
      if (!url.startsWith('/api/characters')) return party('gm');
      if (down) throw new Error('down');
      return [{ id: 'n1', name: 'Goblin', class: null }];
    });
    renderWithProviders(
      <UserProvider user={{ id: 'gm', email: 'gm@example.com' }}>
        <PartyFrame partyId="p1">
          <PartyRollsTab partyId="p1" />
        </PartyFrame>
      </UserProvider>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      messages.combat.enemySheetsLoadError,
    );
    expect(screen.getByRole('link', { name: /Arani/ })).toBeInTheDocument();

    down = false;
    await userEvent.click(screen.getByRole('button', { name: messages.common.retry }));

    expect(await screen.findByRole('link', { name: /Goblin/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

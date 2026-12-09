import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APIError, rpgWorldApi } from '@client';

import { UserProvider } from '@frontend/context/UserContext';
import { buildDemoData } from '@frontend/demo/data/build';
import type { RollTargetView } from '@frontend/hooks/useRollTargets';

import type { PrivateRoll, PublicRoll } from '@backend/contexts/rolls/domain/roll-views';

import { BattleView } from './BattleView';

// The demo's data is built from the content files, as the demo's layout does on the server
vi.mock('server-only', () => ({}));
const demoData = buildDemoData('en');
const mirela = demoData.characters.mirela;

const state = vi.hoisted(() => ({
  isDemo: false,
  targets: [] as RollTargetView[],
  onPartyRoll: null as null | ((roll: unknown) => void),
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'mirela' }),
  usePathname: () => '/system/dnd5e/character/mirela/battle',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@frontend/demo/DemoContext', () => ({ useDemo: () => ({ isDemo: state.isDemo }) }));
vi.mock('@frontend/context/CharacterContext', () => ({
  useLoadedCharacter: () => mirela,
  useCharacterMeta: () => ({ id: 'mirela' }),
}));
vi.mock('@frontend/hooks/useInventory', () => ({
  useInventory: () => ({ inventory: demoData.inventories.mirela }),
}));
vi.mock('@frontend/hooks/useClassResources', () => ({
  useClassResources: () => ({ content: demoData.classes['2014:druid'] }),
}));
vi.mock('@frontend/hooks/useItems', () => ({
  useItems: () => ({ byKey: new Map(), list: [], isLoading: false }),
}));
vi.mock('@frontend/hooks/useConditions', () => ({
  useConditions: () => ({ byKey: new Map(), list: [], isLoading: false }),
}));
vi.mock('@frontend/hooks/useParty', () => ({ useParty: () => ({ party: undefined }) }));
vi.mock('@frontend/hooks/useEncounter', () => ({
  useEncounter: () => ({
    encounter: {
      role: 'player',
      turns: [{ participantId: 'pm', isMine: true, characterId: 'mirela', name: 'Mirela' }],
    },
    setMyInitiative: { mutate: vi.fn(), isPending: false },
    updateParticipant: { mutate: vi.fn(), isPending: false },
  }),
}));
vi.mock('@frontend/hooks/useRollTargets', () => ({
  useRollTargets: () => ({ data: state.targets, isSuccess: true }),
  useTargetChannel: (
    partyId: string | null,
    _targets: unknown,
    onRoll: (roll: unknown) => void,
  ) => {
    state.onPartyRoll = onRoll;
    return { live: true, listening: partyId };
  },
}));
vi.mock('@client', async (original) => ({
  ...(await original<typeof import('@client')>()),
  rpgWorldApi: { post: vi.fn(), get: vi.fn() },
}));

const t = messages.rolls;

const official = (over: Partial<PrivateRoll> = {}): PrivateRoll => ({
  rollId: 'r1',
  actorId: 'u1',
  characterId: 'mirela',
  target: 'self',
  hidden: false,
  what: 'skill:stealth',
  type: 'check',
  mode: 'normal',
  parts: [
    {
      kind: 'dice',
      sign: 1,
      count: 1,
      faces: 20,
      rolls: [12],
      subtotal: 12,
      principal: { kept: 0, natural: 12 },
    },
  ],
  markers: { natural20: false, natural1: false, critical: false },
  total: 14,
  displayTotal: 14,
  warnings: [],
  published: false,
  ...over,
});

const renderBattle = () =>
  renderWithProviders(
    <UserProvider user={{ id: 'u1', email: 'u1@example.com' }}>
      <BattleView />
    </UserProvider>,
  );

describe('BattleView', () => {
  beforeEach(() => {
    state.isDemo = false;
    state.targets = [];
    vi.mocked(rpgWorldApi.post).mockReset();
    localStorage.clear();
  });

  it('só leitura: nenhum campo da ficha, só a fórmula livre', () => {
    renderBattle();
    expect(screen.queryAllByRole('spinbutton')).toHaveLength(0);
    expect(screen.getAllByRole('textbox')).toEqual([screen.getByLabelText(t.free.formula)]);
  });

  it('a Batalha da Mirela (demo): um ataque com a cimitarra e as regras do Druida', () => {
    state.isDemo = true;
    renderBattle();
    expect(screen.getByText('Scimitar (melee)')).toBeInTheDocument();
    // Druid saving throws: Intelligence and Wisdom (+2), WIS 17 → +3 +2
    const wisdom = screen.getByText('Wisdom save').closest('li')!;
    expect(wisdom).toHaveTextContent('+5');
    // Nature is proficient on her sheet: INT 14 → +2 +2
    expect(screen.getByText('Nature').closest('li')).toHaveTextContent('+4');
  });

  it('no demo: sem seletor de destino, e a rolagem é local desde o primeiro toque', async () => {
    state.isDemo = true;
    renderBattle();
    expect(screen.queryByRole('radio', { name: t.target.self })).not.toBeInTheDocument();
    expect(screen.getByText(t.battle.demoLocal)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Roll Stealth' }));
    expect(await screen.findByText(t.result.local)).toBeInTheDocument();
    expect(rpgWorldApi.post).not.toHaveBeenCalled();
    expect(screen.getByTestId('roll-announcer')).toHaveTextContent(/^Stealth: -?\d+$/);
  });

  it('rola pela rota para "só para mim", mostra o resultado e o modo volta para normal', async () => {
    vi.mocked(rpgWorldApi.post).mockResolvedValue(official({ mode: 'advantage' }));
    renderBattle();
    await userEvent.click(screen.getByRole('radio', { name: t.battle.modes.advantage }));
    await userEvent.click(screen.getByRole('button', { name: 'Roll Stealth with advantage' }));
    expect(rpgWorldApi.post).toHaveBeenCalledWith(
      '/api/rolls',
      { characterId: 'mirela', target: 'self', what: 'skill:stealth', mode: 'advantage' },
      expect.anything(),
    );
    expect(await screen.findByTestId('roll-total')).toHaveTextContent('14');
    // The result is a dialog over the page (a phone here): the page behind it is hidden meanwhile
    expect(screen.getByRole('radio', { name: t.battle.modes.normal, hidden: true })).toBeChecked();
    expect(screen.getByTestId('roll-announcer')).toHaveTextContent('Stealth: 14');
  });

  it('uma mesa com o personagem em combate vem marcada, e a rolagem vai para ela', async () => {
    state.targets = [{ partyId: 'p1', name: 'Table A', combat: true, inCombat: true }];
    vi.mocked(rpgWorldApi.post).mockResolvedValue(
      official({ target: 'party:p1', published: true }),
    );
    renderBattle();
    expect(screen.getByRole('radio', { name: /Table A/ })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Roll Initiative for Table A' }));
    expect(vi.mocked(rpgWorldApi.post).mock.calls[0][1]).toMatchObject({
      target: 'party:p1',
      what: 'initiative',
    });
  });

  it('a mesa escolhida que sai da lista: só para mim, mesmo com outra mesa em combate, e não volta sozinha', async () => {
    const tableA = { partyId: 'p1', name: 'Table A', combat: false, inCombat: false };
    const tableB = { partyId: 'p2', name: 'Table B', combat: true, inCombat: true };
    state.targets = [tableA, tableB];
    const { rerender } = renderBattle();
    await userEvent.click(screen.getByRole('radio', { name: /Table A/ }));
    expect(screen.getByRole('radio', { name: /Table A/ })).toBeChecked();

    state.targets = [tableB];
    rerender(
      <UserProvider user={{ id: 'u1', email: 'u1@example.com' }}>
        <BattleView />
      </UserProvider>,
    );
    await waitFor(() => expect(screen.getByRole('radio', { name: t.target.self })).toBeChecked());
    expect(screen.getByText(t.target.removed.replace('{name}', 'Table A'))).toBeInTheDocument();

    // Back on the list later: it is not marked again by itself
    state.targets = [tableA, tableB];
    rerender(
      <UserProvider user={{ id: 'u1', email: 'u1@example.com' }}>
        <BattleView />
      </UserProvider>,
    );
    expect(screen.getByRole('radio', { name: t.target.self })).toBeChecked();
  });

  it('falha de rede: oferece rolar localmente, e só rola no toque, sem chamar a rota de novo', async () => {
    vi.mocked(rpgWorldApi.post).mockRejectedValue(new TypeError('Failed to fetch'));
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Roll Stealth' }));
    expect(await screen.findByText(t.result.failed)).toBeInTheDocument();
    expect(screen.queryByText(t.result.local)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.result.rollLocally }));
    expect(await screen.findByText(t.result.local)).toBeInTheDocument();
    expect(rpgWorldApi.post).toHaveBeenCalledTimes(1);
  });

  it('recusa (4xx): sem a opção local', async () => {
    vi.mocked(rpgWorldApi.post).mockRejectedValue(
      new APIError('roll_error_forbidden', 403, { error: 'roll_error_forbidden' }),
    );
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Roll Stealth' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      messages.common.errors.roll_error_forbidden,
    );
    expect(screen.queryByRole('button', { name: t.result.rollLocally })).not.toBeInTheDocument();
  });

  it('tempo esgotado: o próprio evento que chega pela mesa vira o resultado oficial', async () => {
    state.targets = [{ partyId: 'p1', name: 'Table A', combat: true, inCombat: true }];
    vi.mocked(rpgWorldApi.post).mockRejectedValue(new DOMException('aborted', 'AbortError'));
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Roll Stealth for Table A' }));
    expect(await screen.findByText(t.result.unknown)).toBeInTheDocument();
    const event: PublicRoll = {
      rollId: 'r9',
      actorId: 'u1',
      characterId: 'mirela',
      what: 'skill:stealth',
      type: 'check',
      mode: 'normal',
      parts: [],
      total: 19,
      displayTotal: 19,
    };
    act(() => state.onPartyRoll!(event));
    await waitFor(() => expect(screen.getByTestId('roll-total')).toHaveTextContent('19'));
    expect(screen.queryByRole('button', { name: t.result.rollLocally })).not.toBeInTheDocument();
    expect(within(screen.getByTestId('roll-history')).getByText('19')).toBeInTheDocument();
  });

  it('tempo esgotado: o próprio evento que chegou antes da resposta vira o resultado oficial', async () => {
    // The server publishes before it answers: the event can arrive while the request still waits
    state.targets = [{ partyId: 'p1', name: 'Table A', combat: true, inCombat: true }];
    let reject: (error: unknown) => void = () => {};
    vi.mocked(rpgWorldApi.post).mockReturnValue(
      new Promise((_, rej) => {
        reject = rej;
      }),
    );
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Roll Initiative for Table A' }));
    const event: PublicRoll = {
      rollId: 'r8',
      actorId: 'u1',
      characterId: 'mirela',
      what: 'initiative',
      type: 'check',
      mode: 'normal',
      parts: [],
      total: 17,
      displayTotal: 17,
    };
    act(() => state.onPartyRoll!(event));
    await act(async () => reject(new DOMException('aborted', 'AbortError')));
    await waitFor(() => expect(screen.getByTestId('roll-total')).toHaveTextContent('17'));
    expect(screen.queryByText(t.result.unknown)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.result.rollLocally })).not.toBeInTheDocument();
    // Still the combat's initiative: it can be applied
    expect(screen.getByRole('button', { name: t.apply.button })).toBeInTheDocument();
  });

  it('tempo esgotado: o ataque do NPC volta sem o nome da ação e ainda é o resultado oficial', async () => {
    // The party's event says "attack" only (owner, 2026-12-09); the GM asked for a named one
    state.targets = [{ partyId: 'p1', name: 'Table A', combat: true, inCombat: true }];
    vi.mocked(rpgWorldApi.post).mockRejectedValue(new DOMException('aborted', 'AbortError'));
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /^Roll Attack.*Scimitar/ }));
    expect(await screen.findByText(t.result.unknown)).toBeInTheDocument();
    act(() =>
      state.onPartyRoll!({
        rollId: 'r10',
        actorId: 'u1',
        characterId: null,
        what: 'action:undisclosed:attack',
        type: 'attack',
        mode: 'normal',
        parts: [],
        total: 19,
        displayTotal: 19,
      } satisfies PublicRoll),
    );
    await waitFor(() => expect(screen.getByTestId('roll-total')).toHaveTextContent('19'));
    // In the history it is an attack, with no name
    expect(
      within(screen.getByTestId('roll-history')).getByText(messages.rolls.what.attack),
    ).toBeInTheDocument();
  });

  it('tempo esgotado: um evento meu de antes do pedido não vira a resposta', async () => {
    state.targets = [{ partyId: 'p1', name: 'Table A', combat: true, inCombat: true }];
    renderBattle();
    act(() =>
      state.onPartyRoll!({
        rollId: 'old',
        actorId: 'u1',
        characterId: 'mirela',
        what: 'skill:stealth',
        type: 'check',
        mode: 'normal',
        parts: [],
        total: 5,
        displayTotal: 5,
      } satisfies PublicRoll),
    );
    vi.mocked(rpgWorldApi.post).mockRejectedValue(new DOMException('aborted', 'AbortError'));
    await userEvent.click(screen.getByRole('button', { name: 'Roll Stealth for Table A' }));
    expect(await screen.findByText(t.result.unknown)).toBeInTheDocument();
  });

  it('um segundo toque com a rolagem a caminho não pede de novo nem apaga o "rolando"', async () => {
    let resolve: (roll: PrivateRoll) => void = () => {};
    vi.mocked(rpgWorldApi.post).mockReturnValue(
      new Promise((res) => {
        resolve = res;
      }),
    );
    renderBattle();
    const button = screen.getByRole('button', { name: 'Roll Stealth' });
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(screen.getByRole('radio', { name: t.battle.modes.advantage }));
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(rpgWorldApi.post).toHaveBeenCalledTimes(1);
    // The mode picked for the next roll is still there
    expect(screen.getByRole('radio', { name: t.battle.modes.advantage })).toBeChecked();
    await act(async () => resolve(official()));
    expect(await screen.findByTestId('roll-total')).toHaveTextContent('14');
  });

  it('aplicar ao combate: só na iniciativa oficial para a mesa com o personagem no combate', async () => {
    state.targets = [{ partyId: 'p1', name: 'Table A', combat: true, inCombat: true }];
    vi.mocked(rpgWorldApi.post).mockResolvedValue(
      official({ what: 'initiative', target: 'party:p1', published: true }),
    );
    const { unmount } = renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Roll Initiative for Table A' }));
    expect(await screen.findByRole('button', { name: t.apply.button })).toBeInTheDocument();
    unmount();

    // Only for me: nothing to apply
    state.targets = [{ partyId: 'p1', name: 'Table A', combat: true, inCombat: false }];
    vi.mocked(rpgWorldApi.post).mockResolvedValue(official({ what: 'initiative' }));
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Roll Initiative' }));
    await screen.findByTestId('roll-total');
    expect(screen.queryByRole('button', { name: t.apply.button })).not.toBeInTheDocument();
  });

  it('a local nunca oferece aplicar ao combate', async () => {
    state.targets = [{ partyId: 'p1', name: 'Table A', combat: true, inCombat: true }];
    vi.mocked(rpgWorldApi.post).mockRejectedValue(new TypeError('Failed to fetch'));
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: 'Roll Initiative for Table A' }));
    await userEvent.click(await screen.findByRole('button', { name: t.result.rollLocally }));
    expect(await screen.findByText(t.result.local)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.apply.button })).not.toBeInTheDocument();
  });
});

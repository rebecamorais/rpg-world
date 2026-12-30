import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { GmEncounterView } from '@backend/contexts/combat/domain/Encounter';
import type { PartyView } from '@backend/contexts/parties/domain/PartyView';

import { GmCombatPanel } from './GmCombatPanel';
import { gmRow } from './fixtures';

const mutation = () => ({
  mutate: vi.fn(),
  mutateAsync: vi.fn(async () => undefined),
  isPending: false,
});
const hook = {
  encounter: null as GmEncounterView | null,
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
  create: mutation(),
  finish: mutation(),
  start: mutation(),
  addParticipant: mutation(),
  addParticipants: mutation(),
  updateParticipant: mutation(),
  removeParticipant: mutation(),
  setOrder: mutation(),
  endTurn: mutation(),
  previousTurn: mutation(),
  setConditions: mutation(),
};

vi.mock('sonner', () => ({ toast: vi.fn() }));
vi.mock('@frontend/hooks/useEncounter', () => ({ useEncounter: () => hook }));
vi.mock('@frontend/hooks/useConditions', () => ({
  useConditions: () => ({ list: [], byKey: new Map(), isLoading: false }),
}));
const npcs = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('@frontend/hooks/useCharacters', () => ({
  useCharacters: () => ({ characters: [{ id: 'goblin', name: 'Goblin' }], ...npcs.value }),
}));

const t = messages.combat;
const fill = (text: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), text);
// Every turn toast shares one id, so the next one replaces it instead of stacking
const TURN_TOAST = { id: 'combat-turn' };
const party = {
  id: 'party-1',
  edition: '2024',
  roster: [
    { characterId: 'hero', name: 'Arani' },
    { characterId: 'friend', name: 'Brom' },
    { characterId: 'newbie', name: 'Cael' },
  ],
} as unknown as PartyView;

const running = (round: number): GmEncounterView => ({
  role: 'gm',
  round,
  rows: [
    gmRow({ participantId: 'a', initiative: 8 }),
    gmRow({
      participantId: 'b',
      characterId: 'goblin',
      side: 'enemy',
      name: 'Goblin',
      initiative: 17,
    }),
    gmRow({ participantId: 'c', characterId: 'friend', name: 'Brom', initiative: null }),
  ],
});

describe('GmCombatPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hook.encounter = null;
    hook.isLoading = false;
    hook.isError = false;
  });

  it('sem combate: "Preparar combate" cria um', async () => {
    renderWithProviders(<GmCombatPanel party={party} live />);

    await userEvent.click(screen.getByRole('button', { name: t.prepare }));

    expect(hook.create.mutate).toHaveBeenCalled();
  });

  it('o combate não carregou: mostra o erro com "Tentar de novo", sem "Preparar combate"', async () => {
    hook.isError = true;
    renderWithProviders(<GmCombatPanel party={party} live />);

    expect(screen.getByRole('alert')).toHaveTextContent(t.loadErrorTitle);
    expect(screen.queryByRole('button', { name: t.prepare })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: messages.common.retry }));
    expect(hook.refetch).toHaveBeenCalled();
  });

  it('carregando, não oferece "Preparar combate"', () => {
    hook.isLoading = true;
    renderWithProviders(<GmCombatPanel party={party} live />);

    expect(screen.queryByRole('button', { name: t.prepare })).not.toBeInTheDocument();
  });

  it('com o combate andando, só quem não está na vez esmaece; preparando, ninguém', () => {
    hook.encounter = running(0);
    const { unmount } = renderWithProviders(<GmCombatPanel party={party} live />);
    for (const card of screen.getAllByRole('listitem')) {
      expect(card.querySelector('.bg-character')).not.toHaveClass('grayscale');
    }
    unmount();

    hook.encounter = running(1);
    hook.encounter.rows[1].isCurrent = true;
    renderWithProviders(<GmCombatPanel party={party} live />);
    const [arani, goblin, brom] = screen.getAllByRole('listitem');
    expect(arani.querySelector('.bg-character')).toHaveClass('grayscale');
    expect(goblin.querySelector('.bg-character')).not.toHaveClass('grayscale');
    expect(brom.querySelector('.bg-character')).toHaveClass('grayscale');
  });

  it('a ordenação salva a ordem do sortByInitiative', async () => {
    hook.encounter = running(0);
    renderWithProviders(<GmCombatPanel party={party} live />);

    await userEvent.click(screen.getByRole('button', { name: new RegExp(t.sortByInitiative) }));

    expect(hook.setOrder.mutate).toHaveBeenCalledWith(['b', 'a', 'c']);
  });

  it('"Ordenar por iniciativa" mostra "ordem mudou" quando a lista está fora de ordem', () => {
    hook.encounter = running(0);
    const { unmount } = renderWithProviders(<GmCombatPanel party={party} live />);
    expect(screen.getByRole('button', { name: new RegExp(t.sortByInitiative) })).toHaveTextContent(
      t.orderChanged,
    );
    unmount();

    hook.encounter = running(0);
    const [a, b, c] = hook.encounter.rows;
    hook.encounter.rows = [b, a, c];
    renderWithProviders(<GmCombatPanel party={party} live />);
    expect(screen.getByRole('button', { name: t.sortByInitiative })).not.toHaveTextContent(
      t.orderChanged,
    );
  });

  it('não existe mais subir nem descer', () => {
    hook.encounter = running(0);
    renderWithProviders(<GmCombatPanel party={party} live />);
    expect(screen.queryByRole('button', { name: /^(Move|Subir|Descer)/ })).toBeNull();
  });

  it('"Trocar com" só aparece com vizinho de mesma iniciativa e grava a troca', async () => {
    hook.encounter = running(0);
    hook.encounter.rows[2].initiative = 17;
    hook.encounter.rows[1].isCurrent = true;
    renderWithProviders(<GmCombatPanel party={party} live />);

    // Goblin (17, open: its turn) ties with Brom (17) below; Arani (8) ties with no one
    await userEvent.click(screen.getByRole('button', { name: fill(t.swapWith, { name: 'Brom' }) }));
    expect(hook.setOrder.mutate).toHaveBeenCalledWith(['a', 'c', 'b']);
    expect(screen.queryByRole('button', { name: fill(t.swapWith, { name: 'Arani' }) })).toBeNull();
  });

  describe('Voltar turno', () => {
    it('não aparece preparando o combate', () => {
      hook.encounter = running(0);
      renderWithProviders(<GmCombatPanel party={party} live />);
      expect(screen.queryByRole('button', { name: t.previousTurn })).toBeNull();
    });

    it('Voltar turno chama previousTurn e avisa de quem é a vez', async () => {
      hook.encounter = running(2);
      hook.encounter.rows[1].isCurrent = true;
      hook.previousTurn.mutate.mockImplementation(
        (_: unknown, options?: { onSuccess?: () => void }) => options?.onSuccess?.(),
      );
      renderWithProviders(<GmCombatPanel party={party} live />);

      await userEvent.click(screen.getByRole('button', { name: t.previousTurn }));
      expect(hook.previousTurn.mutate).toHaveBeenCalled();
      expect(toast).toHaveBeenCalledWith(fill(t.turnBackTo, { name: 'Arani' }), TURN_TOAST);
    });

    it('voltando do primeiro, a vez vai para o último jogável', async () => {
      hook.encounter = running(2);
      hook.encounter.rows[0].isCurrent = true;
      hook.encounter.rows.push(
        gmRow({
          participantId: 'd',
          characterId: 'goblin',
          side: 'enemy',
          name: 'Goblin morto',
          hp: { current: 0, max: 7, temp: 0 },
          fate: 'dead',
          deathRevealed: true,
        }),
      );
      hook.previousTurn.mutate.mockImplementation(
        (_: unknown, options?: { onSuccess?: () => void }) => options?.onSuccess?.(),
      );
      renderWithProviders(<GmCombatPanel party={party} live />);

      await userEvent.click(screen.getByRole('button', { name: t.previousTurn }));
      expect(toast).toHaveBeenCalledWith(fill(t.turnBackTo, { name: 'Brom' }), TURN_TOAST);
    });

    it('fica desabilitado na rodada 1 com a vez no primeiro jogável', () => {
      hook.encounter = running(1);
      hook.encounter.rows.unshift(
        gmRow({
          participantId: 'z',
          characterId: 'goblin',
          side: 'enemy',
          name: 'Goblin morto',
          hp: { current: 0, max: 7, temp: 0 },
          fate: 'dead',
          deathRevealed: true,
        }),
      );
      hook.encounter.rows[1].isCurrent = true;
      const { unmount } = renderWithProviders(<GmCombatPanel party={party} live />);
      expect(screen.getByRole('button', { name: t.previousTurn })).toBeDisabled();
      unmount();

      hook.encounter.rows[1].isCurrent = false;
      hook.encounter.rows[2].isCurrent = true;
      renderWithProviders(<GmCombatPanel party={party} live />);
      expect(screen.getByRole('button', { name: t.previousTurn })).toBeEnabled();
    });
  });

  it('"Começar" só na rodada 0; depois, "Encerrar turno" encerra o do atual', async () => {
    hook.encounter = running(0);
    const { unmount } = renderWithProviders(<GmCombatPanel party={party} live />);
    await userEvent.click(screen.getByRole('button', { name: t.start }));
    expect(hook.start.mutate).toHaveBeenCalled();
    unmount();

    hook.encounter = running(2);
    hook.encounter.rows[1].isCurrent = true;
    renderWithProviders(<GmCombatPanel party={party} live />);
    expect(screen.queryByRole('button', { name: t.start })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.endTurn }));
    expect(hook.endTurn.mutate).toHaveBeenCalledWith('b', expect.anything());
  });

  it('"Encerrar turno" avisa de quem é a vez, pulando mortes reveladas', async () => {
    hook.encounter = running(2);
    hook.encounter.rows[1].isCurrent = true;
    hook.encounter.rows.splice(
      2,
      0,
      gmRow({
        participantId: 'd',
        characterId: 'goblin',
        side: 'enemy',
        name: 'Goblin morto',
        hp: { current: 0, max: 7, temp: 0 },
        fate: 'dead',
        deathRevealed: true,
      }),
    );
    hook.endTurn.mutate.mockImplementation((_: unknown, options?: { onSuccess?: () => void }) =>
      options?.onSuccess?.(),
    );
    renderWithProviders(<GmCombatPanel party={party} live />);

    await userEvent.click(screen.getByRole('button', { name: t.endTurn }));
    expect(toast).toHaveBeenCalledWith(fill(t.turnPassedTo, { name: 'Brom' }), TURN_TOAST);
  });

  it('"Encerrar turno" no último volta ao primeiro', async () => {
    hook.encounter = running(2);
    hook.encounter.rows[2].isCurrent = true;
    hook.endTurn.mutate.mockImplementation((_: unknown, options?: { onSuccess?: () => void }) =>
      options?.onSuccess?.(),
    );
    renderWithProviders(<GmCombatPanel party={party} live />);

    await userEvent.click(screen.getByRole('button', { name: t.endTurn }));
    expect(toast).toHaveBeenCalledWith(fill(t.turnPassedTo, { name: 'Arani' }), TURN_TOAST);
  });

  it('a quantidade de NPCs aceita apagar e digitar outro número', async () => {
    const user = userEvent.setup();
    hook.encounter = running(0);
    renderWithProviders(<GmCombatPanel party={party} live />);
    // The form is behind "Add NPC": the list stays the screen
    await user.click(screen.getByRole('button', { name: t.addNpc }));

    const count = screen.getByLabelText(t.count);
    await user.clear(count);
    expect(count).toHaveValue('');
    await user.type(count, '5');
    expect(count).toHaveValue('5');
  });

  it('com uma quantidade que não vale, não adiciona a última que valia', async () => {
    const user = userEvent.setup();
    hook.encounter = running(0);
    renderWithProviders(<GmCombatPanel party={party} live />);
    await user.click(screen.getByRole('button', { name: t.addNpc }));
    await user.click(screen.getByRole('combobox', { name: t.enemySheet }));
    await user.click(screen.getByRole('option', { name: 'Goblin' }));

    const count = screen.getByLabelText(t.count);
    await user.clear(count);
    // "3" is a valid count on the way to "30", which is over the limit
    await user.type(count, '30{Enter}');
    expect(screen.getByRole('button', { name: t.addEnemy })).toBeDisabled();
    expect(hook.addParticipant.mutate).not.toHaveBeenCalled();

    await user.type(count, '{Backspace}{Enter}');
    expect(hook.addParticipant.mutate).toHaveBeenCalledExactlyOnceWith({
      characterId: 'goblin',
      count: 3,
      side: 'enemy',
    });
  });

  it('"Adicionar personagens da mesa" adiciona só os que ainda não estão', async () => {
    hook.encounter = running(0);
    renderWithProviders(<GmCombatPanel party={party} live />);

    await userEvent.click(screen.getByRole('button', { name: t.addPartyCharacters }));

    expect(hook.addParticipants.mutate).toHaveBeenCalledTimes(1);
    expect(hook.addParticipants.mutate).toHaveBeenCalledWith(['newbie']);
  });

  it('"Adicionar personagens da mesa" manda todos que faltam num lote só', async () => {
    hook.encounter = { role: 'gm', round: 0, rows: [] };
    renderWithProviders(<GmCombatPanel party={party} live />);

    await userEvent.click(screen.getByRole('button', { name: t.addPartyCharacters }));

    expect(hook.addParticipants.mutate).toHaveBeenCalledTimes(1);
    expect(hook.addParticipants.mutate).toHaveBeenCalledWith(['hero', 'friend', 'newbie']);
    expect(hook.addParticipant.mutate).not.toHaveBeenCalled();
  });

  it('com todos da mesa no combate, "Adicionar personagens da mesa" some', () => {
    hook.encounter = running(0);
    renderWithProviders(
      <GmCombatPanel party={{ ...party, roster: party.roster.slice(0, 2) }} live />,
    );

    expect(screen.queryByRole('button', { name: t.addPartyCharacters })).not.toBeInTheDocument();
  });

  it('o NPC entra como inimigo por padrão; o mestre pode trocar para aliado', async () => {
    const user = userEvent.setup();
    hook.encounter = running(0);
    renderWithProviders(<GmCombatPanel party={party} live />);
    // The form is behind "Add NPC": the list stays the screen
    await user.click(screen.getByRole('button', { name: t.addNpc }));

    const enemy = screen.getByRole('button', { name: t.enemy });
    const ally = screen.getByRole('button', { name: t.ally });
    expect(enemy).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: t.addEnemy })).toBeInTheDocument();

    await user.click(ally);
    expect(ally).toHaveAttribute('aria-pressed', 'true');
    expect(enemy).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: t.addAlly })).toBeInTheDocument();
  });

  it('adicionar NPC oferece aliado, neutro e inimigo', async () => {
    const user = userEvent.setup();
    hook.encounter = running(0);
    renderWithProviders(<GmCombatPanel party={party} live />);
    // The form is behind "Add NPC": the list stays the screen
    await user.click(screen.getByRole('button', { name: t.addNpc }));

    for (const side of [t.ally, t.neutral, t.enemy]) {
      expect(screen.getByRole('button', { name: side })).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: t.neutral }));
    expect(screen.getByRole('button', { name: t.addNeutral })).toBeInTheDocument();
  });

  it('o link para os NPCs leva à aba de NPCs', async () => {
    hook.encounter = running(0);
    renderWithProviders(<GmCombatPanel party={party} live />);
    await userEvent.setup().click(screen.getByRole('button', { name: t.addNpc }));

    expect(screen.getByRole('link', { name: t.manageEnemySheets })).toHaveAttribute(
      'href',
      '/characters/npcs',
    );
  });

  it('encerrar o combate pede confirmação', async () => {
    hook.encounter = running(1);
    renderWithProviders(<GmCombatPanel party={party} live />);
    const user = userEvent.setup();
    const end = screen.getByRole('button', { name: t.endCombat });

    await user.click(end);
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveAccessibleName(t.endCombatTitle);
    expect(dialog).toHaveTextContent(t.endCombatConfirm);
    await user.click(within(dialog).getByRole('button', { name: messages.common.cancel }));
    expect(hook.finish.mutate).not.toHaveBeenCalled();

    await user.click(end);
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: t.endCombat }),
    );
    expect(hook.finish.mutate).toHaveBeenCalled();
  });

  // Phase 3 (configuracoes-da-mesa): it fell on "Are you sure?"
  it('tirar alguém do combate pergunta com título próprio', async () => {
    hook.encounter = running(1);
    renderWithProviders(<GmCombatPanel party={party} live />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: fill(t.detailsOf, { name: 'Goblin' }) }));
    await user.click(screen.getByRole('button', { name: fill(t.remove, { name: 'Goblin' }) }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveAccessibleName(fill(t.removeConfirm, { name: 'Goblin' }));
    expect(dialog).toHaveTextContent(t.removeConfirmDescription);
  });

  describe('foco depois de confirmar', () => {
    it('se tirar alguém falha, a linha fica e o foco não pula depois para outra', async () => {
      hook.encounter = running(1);
      hook.removeParticipant.mutateAsync.mockRejectedValueOnce(new Error('offline'));
      const { rerender } = renderWithProviders(<GmCombatPanel party={party} live />);
      const user = userEvent.setup();

      await user.click(screen.getByRole('button', { name: fill(t.detailsOf, { name: 'Goblin' }) }));
      const remove = screen.getByRole('button', { name: fill(t.remove, { name: 'Goblin' }) });
      await user.click(remove);
      await user.click(
        within(screen.getByRole('alertdialog')).getByRole('button', {
          name: fill(t.remove, { name: 'Goblin' }),
        }),
      );
      await vi.waitFor(() => expect(hook.removeParticipant.mutateAsync).toHaveBeenCalled());
      // Much later the Goblin leaves for another reason (another tab): the failed answer is over
      const view = running(1);
      hook.encounter = { ...view, rows: view.rows.filter((row) => row.participantId !== 'b') };
      rerender(<GmCombatPanel party={party} live />);

      expect(
        screen.getByRole('button', { name: fill(t.detailsOf, { name: 'Brom' }) }),
      ).not.toHaveFocus();
    });

    it('tirar alguém do combate leva o foco à linha seguinte', async () => {
      hook.encounter = running(1);
      const { rerender } = renderWithProviders(<GmCombatPanel party={party} live />);
      const user = userEvent.setup();

      await user.click(screen.getByRole('button', { name: fill(t.detailsOf, { name: 'Goblin' }) }));
      const remove = screen.getByRole('button', { name: fill(t.remove, { name: 'Goblin' }) });
      await user.click(remove);
      await user.click(
        within(screen.getByRole('alertdialog')).getByRole('button', {
          name: fill(t.remove, { name: 'Goblin' }),
        }),
      );
      await vi.waitFor(() => expect(remove).toHaveFocus());
      // The refetch brings the combat without the Goblin
      const view = running(1);
      hook.encounter = { ...view, rows: view.rows.filter((row) => row.participantId !== 'b') };
      rerender(<GmCombatPanel party={party} live />);

      await vi.waitFor(() =>
        expect(
          screen.getByRole('button', { name: fill(t.detailsOf, { name: 'Brom' }) }),
        ).toHaveFocus(),
      );
    });

    it('encerrar o combate leva o foco a "Preparar combate"', async () => {
      hook.encounter = running(1);
      const { rerender } = renderWithProviders(<GmCombatPanel party={party} live />);
      const user = userEvent.setup();

      const end = screen.getByRole('button', { name: t.endCombat });
      await user.click(end);
      await user.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: t.endCombat }),
      );
      await vi.waitFor(() => expect(end).toHaveFocus());
      hook.encounter = null;
      rerender(<GmCombatPanel party={party} live />);

      await vi.waitFor(() => expect(screen.getByRole('button', { name: t.prepare })).toHaveFocus());
    });
  });

  it('sem conexão em tempo real mostra "Reconectando…"', () => {
    hook.encounter = running(1);
    renderWithProviders(<GmCombatPanel party={party} live={false} />);

    expect(screen.getByRole('status')).toHaveTextContent(t.reconnecting);
  });

  describe('tela larga', () => {
    const fight = (): GmEncounterView => {
      const view = running(1);
      return { ...view, rows: view.rows.map((row, i) => ({ ...row, isCurrent: i === 0 })) };
    };

    beforeEach(() => {
      vi.spyOn(window, 'matchMedia').mockImplementation(
        (query) =>
          ({
            matches: true,
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
          }) as unknown as MediaQueryList,
      );
    });
    afterEach(() => vi.restoreAllMocks());

    it('as edições ficam num painel ao lado: primeiro quem tem a vez, depois quem o mestre escolher', async () => {
      hook.encounter = fight();
      renderWithProviders(<GmCombatPanel party={party} live />);

      expect(screen.getByRole('heading', { name: 'Arani' })).toBeInTheDocument();
      // The turn bar says who plays next ("Next: Goblin", the name in bold)
      const nextUp = t.nextUp.replace(/<\/?strong>/g, '').replace('{name}', 'Goblin');
      expect(
        screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === nextUp),
      ).toBeInTheDocument();

      await userEvent.click(
        screen.getByRole('button', { name: t.detailsOf.replace('{name}', 'Goblin') }),
      );

      expect(screen.getByRole('heading', { name: 'Goblin' })).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: t.detailsOf.replace('{name}', 'Goblin') }),
      ).toHaveAttribute('aria-pressed', 'true');
    });

    const turnOf = (index: number): GmEncounterView => {
      const view = fight();
      return { ...view, rows: view.rows.map((row, i) => ({ ...row, isCurrent: i === index })) };
    };
    const hpField = (name: string) =>
      screen.getByRole('spinbutton', { name: t.hpOf.replace('{name}', name) });

    it('o turno passa enquanto o mestre digita os PV: o painel fica, e o número é salvo ao sair', async () => {
      hook.encounter = turnOf(0);
      const { rerender } = renderWithProviders(<GmCombatPanel party={party} live />);
      await userEvent.click(
        screen.getByRole('button', { name: t.detailsOf.replace('{name}', 'Goblin') }),
      );
      await userEvent.clear(hpField('Goblin'));
      await userEvent.type(hpField('Goblin'), '2');

      hook.encounter = turnOf(2);
      rerender(<GmCombatPanel party={party} live />);
      expect(hpField('Goblin')).toHaveValue(2);
      // Half a number is never sent on its own
      expect(hook.updateParticipant.mutate).not.toHaveBeenCalled();

      await userEvent.tab();
      expect(hook.updateParticipant.mutate).toHaveBeenCalledExactlyOnceWith({
        participantId: 'b',
        hpCurrent: 2,
      });

      // Done typing: the next turn takes the panel along again
      hook.encounter = turnOf(0);
      rerender(<GmCombatPanel party={party} live />);
      expect(screen.getByRole('heading', { name: 'Arani' })).toBeInTheDocument();
    });

    it('o campo some com o foco nele (o valor mudou em outro lugar): o painel volta a seguir a vez', async () => {
      hook.encounter = turnOf(1);
      const { rerender } = renderWithProviders(<GmCombatPanel party={party} live />);
      await userEvent.click(hpField('Goblin'));

      const changed = turnOf(1);
      hook.encounter = {
        ...changed,
        rows: changed.rows.map((row) => ({ ...row, hp: { ...row.hp, current: 1 } })),
      };
      rerender(<GmCombatPanel party={party} live />);
      hook.encounter = turnOf(2);
      rerender(<GmCombatPanel party={party} live />);

      expect(screen.getByRole('heading', { name: 'Brom' })).toBeInTheDocument();
    });

    it('também quando ele edita quem tinha a vez, sem ter escolhido ninguém', async () => {
      hook.encounter = turnOf(1);
      const { rerender } = renderWithProviders(<GmCombatPanel party={party} live />);
      await userEvent.clear(hpField('Goblin'));
      await userEvent.type(hpField('Goblin'), '3');

      hook.encounter = turnOf(2);
      rerender(<GmCombatPanel party={party} live />);
      await userEvent.tab();

      expect(hook.updateParticipant.mutate).toHaveBeenCalledExactlyOnceWith({
        participantId: 'b',
        hpCurrent: 3,
      });
    });
  });
});

describe('GmCombatPanel: as fichas de NPC', () => {
  beforeEach(() => {
    hook.encounter = running(0);
    hook.isLoading = false;
    hook.isError = false;
  });
  afterEach(() => (npcs.value = {}));

  const openAdd = async () => {
    renderWithProviders(<GmCombatPanel party={party} live />);
    await userEvent.click(screen.getByRole('button', { name: t.addNpc }));
  };

  it('carregando não é "você não tem NPCs"', async () => {
    npcs.value = { characters: [], isLoading: true };
    await openAdd();

    expect(screen.queryByText(t.noEnemySheets)).not.toBeInTheDocument();
  });

  it('a falha também não, e deixa tentar de novo', async () => {
    const refetch = vi.fn();
    npcs.value = { characters: [], failed: true, refetch };
    await openAdd();

    expect(screen.getByRole('alert')).toHaveTextContent(t.enemySheetsLoadError);
    expect(screen.queryByText(t.noEnemySheets)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: messages.common.retry }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});

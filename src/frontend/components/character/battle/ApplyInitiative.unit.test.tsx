import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApplyInitiative } from './ApplyInitiative';

const t = messages.rolls.apply;

const hook = vi.hoisted(() => ({
  encounter: undefined as unknown,
  partyAsked: '' as string,
  setMyInitiative: { mutate: vi.fn(), isPending: false },
  updateParticipant: { mutate: vi.fn(), isPending: false },
}));
vi.mock('@frontend/hooks/useEncounter', () => ({
  useEncounter: (partyId: string) => {
    hook.partyAsked = partyId;
    return hook;
  },
}));

const turn = (over: object) => ({
  participantId: 'x',
  name: 'Someone',
  isMine: false,
  characterId: null,
  initiative: null,
  ...over,
});
const row = (over: object) => ({
  participantId: 'x',
  characterId: 'other',
  name: 'Other',
  ...over,
});

describe('ApplyInitiative', () => {
  beforeEach(() => {
    hook.setMyInitiative.mutate.mockReset();
    hook.updateParticipant.mutate.mockReset();
  });

  it('jogador: grava pela própria linha (isMine e o characterId da ficha), no combate da mesa do destino', async () => {
    hook.encounter = {
      role: 'player',
      turns: [
        turn({ participantId: 'mine-other', isMine: true, characterId: 'c2' }),
        turn({ participantId: 'mine', isMine: true, characterId: 'c1' }),
        turn({ participantId: 'theirs', characterId: null }),
      ],
    };
    renderWithProviders(<ApplyInitiative partyId="p1" characterId="c1" total={17} />);
    expect(hook.partyAsked).toBe('p1');
    await userEvent.click(screen.getByRole('button', { name: t.button }));
    expect(hook.setMyInitiative.mutate).toHaveBeenCalledWith(
      { participantId: 'mine', initiative: 17 },
      expect.anything(),
    );
    expect(hook.updateParticipant.mutate).not.toHaveBeenCalled();
  });

  it('mestre com um participante da ficha: updateParticipant', async () => {
    hook.encounter = {
      role: 'gm',
      rows: [row({ participantId: 'g1', characterId: 'c1', name: 'Goblin' })],
    };
    renderWithProviders(<ApplyInitiative partyId="p1" characterId="c1" total={12} />);
    await userEvent.click(screen.getByRole('button', { name: t.button }));
    expect(hook.updateParticipant.mutate).toHaveBeenCalledWith(
      { participantId: 'g1', initiative: 12 },
      expect.anything(),
    );
  });

  it('três goblins da mesma ficha: um menu com os nomes, e grava só o escolhido', async () => {
    hook.encounter = {
      role: 'gm',
      rows: [
        row({ participantId: 'g1', characterId: 'c1', name: 'Goblin 1' }),
        row({ participantId: 'g2', characterId: 'c1', name: 'Goblin 2' }),
        row({ participantId: 'g3', characterId: 'c1', name: 'Goblin 3' }),
        row({ participantId: 'h', characterId: 'hero', name: 'Hero' }),
      ],
    };
    renderWithProviders(<ApplyInitiative partyId="p1" characterId="c1" total={9} />);
    expect(screen.getByRole('group', { name: t.choose })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hero' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Goblin 2' }));
    expect(hook.updateParticipant.mutate).toHaveBeenCalledTimes(1);
    expect(hook.updateParticipant.mutate).toHaveBeenCalledWith(
      { participantId: 'g2', initiative: 9 },
      expect.anything(),
    );
  });

  it('total fora de −10 a 99: desabilitado com o motivo', () => {
    hook.encounter = { role: 'gm', rows: [row({ participantId: 'g1', characterId: 'c1' })] };
    renderWithProviders(<ApplyInitiative partyId="p1" characterId="c1" total={100} />);
    const button = screen.getByRole('button', { name: t.button });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(t.outOfRange);
  });

  it('sem combate, ou sem o personagem nele: nada', () => {
    hook.encounter = undefined;
    const { unmount } = renderWithProviders(
      <ApplyInitiative partyId="p1" characterId="c1" total={10} />,
    );
    expect(screen.queryByTestId('apply-initiative')).not.toBeInTheDocument();
    unmount();
    hook.encounter = { role: 'player', turns: [turn({ isMine: false })] };
    renderWithProviders(<ApplyInitiative partyId="p1" characterId="c1" total={10} />);
    expect(screen.queryByTestId('apply-initiative')).not.toBeInTheDocument();
  });

  it('depois de gravar: diz o número aplicado', async () => {
    hook.encounter = { role: 'gm', rows: [row({ participantId: 'g1', characterId: 'c1' })] };
    hook.updateParticipant.mutate.mockImplementation((_v, { onSuccess }) => onSuccess());
    renderWithProviders(<ApplyInitiative partyId="p1" characterId="c1" total={12} />);
    await userEvent.click(screen.getByRole('button', { name: t.button }));
    expect(screen.getByRole('button', { name: 'Applied: 12' })).toBeInTheDocument();
  });
});

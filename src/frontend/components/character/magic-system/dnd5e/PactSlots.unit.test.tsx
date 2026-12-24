import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithCharacter } from '@tests/helpers/character';
import { srdClass } from '@tests/helpers/class-content';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RestButtons } from '@frontend/components/character/rest/RestButtons';
import CombatStatsSection from '@frontend/components/character/stats/CombatStatsSection';
import { useCharacterActions } from '@frontend/context/CharacterContext';
import { resolvePatch } from '@frontend/hooks/useDraft';

import { buildResourceBoxes } from '@shared/systems/dnd5e/class-resources';
import type { Edition } from '@shared/systems/dnd5e/content/editions';
import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import { ResourcesCard } from '../../resources/ResourcesCard';
import { PactSlotsLine } from './PactSlotsLine';

const source = vi.hoisted(() => ({ readOnly: false, loading: false }));
vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'c1' }) }));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));
vi.mock('@frontend/hooks/useSheetSource', async (original) => ({
  ...(await original<object>()),
  useSheetSource: () => ({ readOnly: source.readOnly, embedded: false, pagesPath: '/x' }),
}));
vi.mock('@frontend/hooks/useClassResources', async () => ({
  ...(await import('@tests/helpers/class-hooks')).classHooks(
    (edition: Edition | undefined, classId: string | null) => ({
      content: edition && classId && !source.loading ? srdClass(edition, classId) : null,
      loading: source.loading,
    }),
  ),
}));

const KEY = 'class:warlock:pact-slots';
const warlock = (overrides: Partial<DnD5eCharacter> = {}): DnD5eCharacter => ({
  ...createDnD5eCharacter('owner', 'Morrigan'),
  id: 'c1',
  class: 'warlock',
  edition: '2014',
  level: 5,
  hpMax: 30,
  hpCurrent: 30,
  ...overrides,
});
const OLD = warlock({ spellSlots: { '3': { max: 2, used: 1 } } });
const NEW = warlock({ resources: { [KEY]: { used: 1 } } });

const invite = () => screen.queryByRole('region', { name: 'Separate your pact slots?' });

beforeEach(() => {
  source.readOnly = false;
  source.loading = false;
  vi.mocked(toast).mockClear();
  vi.mocked(toast.success).mockClear();
});

describe('Status do bruxo com os espaços de pacto à parte', () => {
  it('mostra a linha de pacto e gastar salva só ela, sem convite', async () => {
    const { sentNow } = renderWithCharacter(<CombatStatsSection />, NEW);

    expect(screen.getByText('Pact · Lv 3')).toBeInTheDocument();
    expect(invite()).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set up magic' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Level 3 pact slot 1, available' }));
    expect(sentNow()).toEqual({ resources: { [KEY]: { used: 2 } } });
  });

  it('enquanto a classe carrega, não oferece configurar a magia', () => {
    source.loading = true;
    renderWithCharacter(<CombatStatsSection />, NEW);
    expect(screen.queryByRole('button', { name: 'Set up magic' })).not.toBeInTheDocument();
  });

  it('só leitura: a linha aparece também para quem só olha', () => {
    source.readOnly = true;
    renderWithCharacter(<CombatStatsSection />, NEW);
    expect(screen.getByText('Pact · Lv 3')).toBeInTheDocument();
  });

  it('configurações: o máximo à mão fica no rascunho, e volta ao da classe', async () => {
    const user = userEvent.setup();
    const { draft, saveNow } = renderWithCharacter(<CombatStatsSection />, NEW);
    await user.click(screen.getByRole('button', { name: 'Configure magic system' }));
    const dialog = within(screen.getByRole('dialog'));

    await user.click(dialog.getByRole('button', { name: 'Increase: Pact slots (level 3)' }));
    expect(draft().resources).toEqual({ [KEY]: { used: 1, overrides: { max: 3 } } });
    // Moving them waits for the pending edit
    expect(dialog.getByRole('button', { name: 'Move to the ordinary slots' })).toBeDisabled();

    await user.click(dialog.getByRole('button', { name: 'Use your class’s (2)' }));
    expect(draft().resources).toEqual({ [KEY]: { used: 1 } });
    expect(saveNow).not.toHaveBeenCalled();
  });

  it('configurações: passar para os comuns leva os usados', async () => {
    const user = userEvent.setup();
    const { sentChecked } = renderWithCharacter(<CombatStatsSection />, NEW);
    await user.click(screen.getByRole('button', { name: 'Configure magic system' }));
    await user.click(screen.getByRole('button', { name: 'Move to the ordinary slots' }));
    expect(sentChecked()).toEqual({
      spellSlots: { '3': { max: 2, used: 1 } },
      resources: { [KEY]: { used: 0, hidden: true } },
    });
  });
});

describe('bruxo de antes: o convite', () => {
  it('a ficha fica como está: a linha de espaços e nenhuma de pacto; o convite diz o que faz', () => {
    renderWithCharacter(<CombatStatsSection />, OLD);

    expect(screen.getByText('Lv 3').parentElement).toHaveTextContent('Lv 3 · 1 of 2');
    expect(screen.queryByText('Pact · Lv 3')).not.toBeInTheDocument();
    expect(invite()).toHaveTextContent(
      'Your level 3 slots (1 of 2 left) become pact slots. Any other slots stay as they are.',
    );
  });

  it('aceitar salva as duas mudanças juntas, e Desfazer devolve a linha com os usados de agora', async () => {
    const { saveChecked, sentChecked } = renderWithCharacter(<CombatStatsSection />, OLD);
    await userEvent.click(screen.getByRole('button', { name: 'Separate pact slots' }));

    expect(sentChecked()).toEqual({
      spellSlots: {},
      resources: { [KEY]: { used: 1, hidden: false } },
    });

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const { action } = vi.mocked(toast.success).mock.calls[0][1] as unknown as {
      action: { label: string; onClick: () => void };
    };
    expect(action.label).toBe('Undo');
    action.onClick();
    const now = { ...OLD, spellSlots: {}, resources: { [KEY]: { used: 2 } } };
    expect(resolvePatch(saveChecked.mock.calls.at(-1)![0], now)).toEqual({
      spellSlots: { '3': { max: 2, used: 2 } },
      resources: { [KEY]: { used: 0, hidden: true } },
    });
  });

  it('se não salvar, não diz que separou', async () => {
    const { saveChecked } = renderWithCharacter(<CombatStatsSection />, OLD);
    saveChecked.mockResolvedValueOnce('failed');
    await userEvent.click(screen.getByRole('button', { name: 'Separate pact slots' }));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('"deixar como está" guarda só a resposta', async () => {
    const { sentChecked } = renderWithCharacter(<CombatStatsSection />, OLD);
    await userEvent.click(screen.getByRole('button', { name: 'Keep as it is' }));
    expect(sentChecked()).toEqual({ resources: { [KEY]: { used: 0, hidden: true } } });
  });

  it('com mudanças por salvar, espera e diz por quê', async () => {
    function EditAc() {
      const { update } = useCharacterActions();
      return <button onClick={() => update({ ac: 15 })}>editar CA</button>;
    }
    renderWithCharacter(
      <>
        <EditAc />
        <CombatStatsSection />
      </>,
      OLD,
    );
    await userEvent.click(screen.getByRole('button', { name: 'editar CA' }));
    const accept = screen.getByRole('button', { name: 'Separate pact slots' });
    expect(accept).toBeDisabled();
    expect(accept).toHaveAccessibleDescription('Save or discard your changes first.');
  });

  it.each<[string, Partial<DnD5eCharacter>]>([
    ['quem já respondeu', { resources: { [KEY]: { used: 0, hidden: true } } }],
    ['sem edição', { edition: undefined }],
    ['com pontos de magia', { spellcastingSystem: 'points' }],
    ['multiclasse', { class: 'Warlock/Paladin' }],
    ['outra classe', { class: 'sorcerer' }],
  ])('%s não vê o convite', (_, overrides) => {
    renderWithCharacter(<CombatStatsSection />, { ...OLD, ...overrides });
    expect(invite()).not.toBeInTheDocument();
  });

  it('só leitura não vê o convite', () => {
    source.readOnly = true;
    renderWithCharacter(<CombatStatsSection />, OLD);
    expect(invite()).not.toBeInTheDocument();
  });
});

describe('descanso curto', () => {
  it('Recuperar devolve o pacto e não os comuns; Desfazer devolve os gastos', async () => {
    const user = userEvent.setup();
    const c = { ...NEW, spellSlots: { '1': { max: 4, used: 3 } } };
    const { saveNow, sentNow } = renderWithCharacter(<RestButtons />, c);
    await user.click(screen.getByRole('button', { name: 'Short rest' }));
    expect(
      screen.getByText('Other spell slots and HP do not return on a short rest'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Recover' }));
    expect(sentNow()).toEqual({ resources: { [KEY]: { used: 0 } } });
    const recovered = { ...c, ...resolvePatch(saveNow.mock.calls[0][0], c) };
    expect(screen.getByRole('checkbox', { name: 'Pact slots return' })).toBeChecked();

    const { action } = vi.mocked(toast.success).mock.calls[0][1] as unknown as {
      action: { onClick: () => void };
    };
    action.onClick();
    expect(resolvePatch(saveNow.mock.calls.at(-1)![0], recovered)).toEqual({
      resources: { [KEY]: { used: 1 } },
    });
  });

  it('bruxo de antes: só o lembrete, sem Recuperar', async () => {
    renderWithCharacter(<RestButtons />, OLD);
    await userEvent.click(screen.getByRole('button', { name: 'Short rest' }));
    expect(screen.getByRole('checkbox', { name: 'Pact slots return' })).not.toBeChecked();
    expect(screen.queryByRole('button', { name: 'Recover' })).not.toBeInTheDocument();
  });
});

describe('bruxo como segunda classe, com os níveis separados', () => {
  const multi = (overrides: Partial<DnD5eCharacter> = {}) =>
    warlock({
      class: 'Fighter 5 / Warlock 5',
      level: 10,
      classLevels: [
        { classId: 'fighter', level: 5 },
        { classId: 'warlock', level: 5 },
      ],
      ...overrides,
    });
  const APART = multi({ resources: { [KEY]: { used: 1 } } });

  it('a linha de pacto continua, com os espaços do nível de bruxo, e gasta só ela', async () => {
    const { sentNow } = renderWithCharacter(<CombatStatsSection />, APART);
    expect(screen.getByText('Pact · Lv 3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set up magic' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Level 3 pact slot 1, available' }));
    expect(sentNow()).toEqual({ resources: { [KEY]: { used: 2 } } });
  });

  it('o descanso curto devolve o pacto', async () => {
    const user = userEvent.setup();
    const { sentNow } = renderWithCharacter(<RestButtons />, APART);
    await user.click(screen.getByRole('button', { name: 'Short rest' }));
    await user.click(screen.getByRole('button', { name: 'Recover' }));
    expect(sentNow().resources?.[KEY]).toEqual({ used: 0 });
  });

  it('com uma linha comum no nível do pacto, não convida; nas configurações dá para separar', async () => {
    const user = userEvent.setup();
    const { sentChecked } = renderWithCharacter(
      <CombatStatsSection />,
      multi({ spellSlots: { '3': { max: 5, used: 3 } } }),
    );
    expect(invite()).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Configure magic system' }));
    await user.click(screen.getByRole('button', { name: 'Separate pact slots' }));
    expect(sentChecked()).toEqual({
      spellSlots: { '3': { max: 3, used: 1 } },
      resources: { [KEY]: { used: 2, hidden: false } },
    });
  });
});

describe('o que devolve espaços de pacto', () => {
  const cardOf = (character: DnD5eCharacter) =>
    renderWithCharacter(
      <ResourcesCard
        boxes={buildResourceBoxes({
          content: srdClass(character.edition!, 'warlock'),
          subclassId: null,
          level: character.level,
          attributes: character.attributes,
          state: character.resources,
        })}
      />,
      character,
    );

  it('2024: usar Astúcia Mágica oferece a metade, e só aplica se a pessoa aceitar', async () => {
    const c = { ...NEW, edition: '2024' as const, resources: { [KEY]: { used: 2 } } };
    const { saveNow, sentNow } = cardOf(c);
    await userEvent.click(screen.getByRole('button', { name: 'Magical Cunning 1, available' }));

    expect(sentNow()).toEqual({ resources: { 'class:warlock:magical-cunning': { used: 1 } } });
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(saveNow).toHaveBeenCalledTimes(1);
    const { action } = vi.mocked(toast).mock.calls[0][1] as unknown as {
      action: { label: string; onClick: () => void };
    };
    expect(action.label).toBe('Regain 1 slot');
    action.onClick();
    expect(sentNow()).toEqual({ resources: { [KEY]: { used: 1 } } });
  });

  it('devolver o uso da caixa não oferece nada', async () => {
    cardOf({
      ...NEW,
      edition: '2024',
      resources: { [KEY]: { used: 2 }, 'class:warlock:magical-cunning': { used: 1 } },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Magical Cunning 1, spent' }));
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('aba Magias', () => {
  it('diz quantos espaços de pacto restam e em que nível conjuram; sem pacto à parte, nada', () => {
    const { unmount } = renderWithCharacter(<PactSlotsLine />, NEW);
    expect(
      screen.getByText('Pact slots: 1 of 2 left. Your spells of level 1 to 3 are cast at level 3.'),
    ).toBeInTheDocument();
    unmount();
    renderWithCharacter(<PactSlotsLine />, OLD);
    expect(screen.queryByText(/Pact slots/)).not.toBeInTheDocument();
  });
});

describe('níveis separados por classe e ainda não salvos', () => {
  // Saved with both classes only in the text: no pact there yet, though the draft shows it
  const SAVED = warlock({
    class: 'Guerreiro/Bruxo',
    level: 10,
    resources: { [KEY]: { used: 1 } },
  });
  const separated = {
    classLevels: [
      { classId: 'fighter' as const, level: 5 },
      { classId: 'warlock' as const, level: 5 },
    ],
  };

  it('gastar um espaço de pacto entra no rascunho, junto da separação', async () => {
    const { update, saveNow, draft } = renderWithCharacter(<CombatStatsSection />, SAVED);
    // As the server does: the patch is read on the saved sheet
    saveNow.mockImplementation(async (patch) => void resolvePatch(patch, SAVED));
    act(() => update(separated));

    await userEvent.click(screen.getByRole('button', { name: 'Level 3 pact slot 1, available' }));

    await waitFor(() => expect(draft().resources?.[KEY]).toEqual({ used: 2 }));
  });

  it('o descanso só marca o que a ficha salva recuperou', async () => {
    const { update, saveNow } = renderWithCharacter(<RestButtons />, SAVED);
    saveNow.mockImplementation(async (patch) => void resolvePatch(patch, SAVED));
    act(() => update(separated));

    await userEvent.click(screen.getByRole('button', { name: 'Short rest' }));
    const pact = screen.getByRole('checkbox', { name: /pact/i });
    await userEvent.click(screen.getByRole('button', { name: 'Recover' }));

    await waitFor(() => expect(saveNow).toHaveBeenCalled());
    expect(pact).not.toBeChecked();
  });
});

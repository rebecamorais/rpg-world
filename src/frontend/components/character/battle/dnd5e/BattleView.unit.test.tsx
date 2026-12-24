import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APIError, rpgWorldApi } from '@client';

import { RollSessionProvider } from '@frontend/components/rolls/RollSession';
import { UserProvider } from '@frontend/context/UserContext';
import { buildDemoData } from '@frontend/demo/data/build';
import type { RollTargetView } from '@frontend/hooks/useRollTargets';

import type { PrivateRoll, PublicRoll } from '@backend/contexts/rolls/domain/roll-views';

import { getModifier, getProficiencyBonus } from '@shared/systems/dnd5e/calculations';

import { BattleView } from './BattleView';

// The demo's data is built from the content files, as the demo's layout does on the server
vi.mock('server-only', () => ({}));
const demoData = buildDemoData('en');
const mirela = demoData.characters.mirela;

const state = vi.hoisted(() => ({
  isDemo: false,
  targets: [] as RollTargetView[],
  onPartyRoll: null as null | ((roll: unknown) => void),
  /** Another sheet in place of Mirela, for one test. */
  sheet: null as null | Record<string, unknown>,
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'mirela' }),
  usePathname: () => '/system/dnd5e/character/mirela/battle',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@frontend/demo/DemoContext', () => ({ useDemo: () => ({ isDemo: state.isDemo }) }));
vi.mock('@frontend/context/CharacterContext', () => ({
  useLoadedCharacter: () => state.sheet ?? mirela,
  useCharacterMeta: () => ({ id: 'mirela' }),
}));
const backpack = vi.hoisted(() => ({ value: null as null | Record<string, unknown> }));
vi.mock('@frontend/hooks/useInventory', () => ({
  useInventory: () => backpack.value ?? { inventory: demoData.inventories.mirela },
}));
vi.mock('@frontend/hooks/useClassResources', async () => ({
  ...(await import('@tests/helpers/class-hooks')).classHooks(() => ({
    content: demoData.classes['2014:druid'],
  })),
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

const posts = () =>
  vi.mocked(rpgWorldApi.post).mock.calls.map((call) => call[1] as Record<string, string>);

const tree = (battle = true) => (
  <UserProvider user={{ id: 'u1', email: 'u1@example.com' }}>
    <RollSessionProvider rollerId="mirela" rollerName="Mirela">
      {battle && <BattleView />}
    </RollSessionProvider>
  </UserProvider>
);
const renderBattle = () => renderWithProviders(tree());

const openGroup = (name: keyof typeof t.battle.groupNames) =>
  userEvent.click(screen.getByRole('tab', { name: t.battle.groupNames[name] }));
/** Presses a skill's button, wherever the person is. */
const rollStealth = async () => {
  await openGroup('checks');
  await userEvent.click(screen.getByRole('button', { name: /^Stealth/ }));
};
const total = () => screen.findByTestId('roll-total', {}, { timeout: 2000 });
/**
 * Fixes the d20 of a roll made here in the browser (the demo). A natural 20 on an attack also
 * announces the critical hit, so with a random die the exact text failed one run in twenty.
 */
const localD20 = (face: number) =>
  vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
    (array as unknown as Uint32Array).fill(face - 1);
    return array;
  });
const history = () => screen.getByTestId('roll-panel').querySelector('#roll-panel-history')!;

const TABLE_A: RollTargetView = {
  partyId: 'p1',
  name: 'Table A',
  gm: false,
  combat: true,
  inCombat: true,
};
const lostAnswer = () =>
  vi.mocked(rpgWorldApi.post).mockRejectedValue(new TypeError('Failed to fetch'));

/** My own roll on the party's channel, tied to the last request. */
const event = (over: Partial<PublicRoll> = {}): PublicRoll => ({
  rollId: 'r9',
  requestId: posts().at(-1)?.requestId,
  actorId: 'u1',
  characterId: 'mirela',
  what: 'skill:stealth',
  type: 'check',
  mode: 'normal',
  parts: [],
  total: 19,
  displayTotal: 19,
  ...over,
});

describe('BattleView', () => {
  let die: ReturnType<typeof localD20> | undefined;
  afterEach(() => die?.mockRestore());
  beforeEach(() => {
    state.isDemo = false;
    state.targets = [];
    state.sheet = null;
    vi.mocked(rpgWorldApi.post).mockReset();
    // Nobody holds the lost answer, unless a test says so
    vi.mocked(rpgWorldApi.get)
      .mockReset()
      .mockRejectedValue(new APIError('x', 404, { error: 'roll_error_not_held' }));
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('rpgworld:roll-look:u1', 'instant');
  });

  it('um grupo por vez, e nenhum campo da ficha: só a fórmula livre', async () => {
    renderBattle();
    for (const group of ['attacks', 'saves', 'checks'] as const) {
      await openGroup(group);
      expect(screen.queryAllByRole('spinbutton')).toHaveLength(0);
      expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    }
    expect(screen.queryByText('Scimitar (melee)')).not.toBeInTheDocument();
    await openGroup('dice');
    expect(screen.getAllByRole('textbox')).toEqual([screen.getByLabelText(t.free.formula)]);
  });

  it('toda rolagem da ficha continua possível', async () => {
    state.isDemo = true;
    const offered = new Set<string>();
    renderBattle();
    for (const group of ['attacks', 'saves', 'checks', 'dice'] as const) {
      await openGroup(group);
      for (const button of within(screen.getByRole('tabpanel')).getAllByRole('button')) {
        const name = button.getAttribute('aria-label');
        if (name) offered.add(name);
      }
    }
    // Scimitar: attack and damage; 6 saves; 18 skills and 6 ability checks; 7 dice
    expect(offered.size).toBe(2 + 6 + 24 + 7);
    expect(screen.getByRole('button', { name: /^Initiative/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.free.roll })).toBeInTheDocument();
  });

  it('a Batalha da Mirela (demo): a cimitarra com os números somados e as regras do Druida', async () => {
    state.isDemo = true;
    renderBattle();
    const card = screen.getByText('Scimitar (melee)').closest('li')!;
    expect(within(card).getByRole('button', { name: /^Damage/ })).toHaveTextContent(/1d6\+\d$/);
    await openGroup('saves');
    // Druid saving throws: Intelligence and Wisdom (+2), WIS 17 → +3 +2
    expect(screen.getByRole('button', { name: /^Wisdom/ })).toHaveTextContent('+5');
    await openGroup('checks');
    // Nature is proficient on her sheet: INT 14 → +2 +2
    expect(screen.getByRole('button', { name: /^Nature/ })).toHaveTextContent('+4');
  });

  describe('Magias (#400)', () => {
    const THUNDERWAVE = 'dnd5e:srd-5.1:spell:thunderwave';
    const PRODUCE_FLAME = 'dnd5e:srd-5.1:spell:produce-flame';
    const CURE = 'dnd5e:srd-5.1:spell:cure-wounds';
    // The blocks as the SRD 5.1 files serve them (M5 of R401)
    const SPELLS = [
      {
        id: PRODUCE_FLAME,
        name: 'Produce Flame',
        level: 0,
        mechanics: {
          attack: 'ranged',
          effects: [
            {
              kind: 'damage',
              damageType: 'fire',
              formula: '1d8',
              scaling: { by: 'character', at: { '5': '2d8', '11': '3d8', '17': '4d8' } },
            },
          ],
        },
      },
      { id: THUNDERWAVE, name: 'Thunderwave', level: 1, isPrepared: true },
      {
        id: 'dnd5e:srd-5.1:spell:entangle',
        name: 'Entangle',
        level: 1,
        concentration: true,
        description: 'Grasping weeds and vines sprout from the ground.',
        mechanics: { save: { ability: 'STR', onSuccess: 'none' }, effects: [] },
      },
      {
        id: CURE,
        name: 'Cure Wounds',
        level: 1,
        mechanics: {
          effects: [
            {
              kind: 'healing',
              formula: '1d8',
              addAbility: true,
              scaling: { by: 'slot', every: 1, add: '1d8' },
            },
          ],
        },
      },
      {
        id: 'dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000001',
        name: 'Broken Bolt',
        level: 0,
        homebrew: {
          updatedAt: '2026-12-14',
          archived: false,
          invalid: true,
          levelUnknown: true,
        },
      },
    ];
    const spellReads = () =>
      vi.mocked(rpgWorldApi.get).mock.calls.filter(([url]) => String(url).includes('/spells'));

    beforeEach(() => {
      vi.mocked(rpgWorldApi.get).mockImplementation(async (url: string) => {
        if (url.includes('/spells')) return SPELLS;
        throw new APIError('x', 404, { error: 'roll_error_not_held' });
      });
    });

    it('só lê as magias ao abrir o grupo; mostra ataque, CD e espaços da ficha', async () => {
      renderBattle();
      expect(spellReads()).toHaveLength(0);
      await openGroup('spells');
      const list = await screen.findByTestId('battle-spells');
      expect(spellReads()).toHaveLength(1);

      // Mirela has the ability saved and no number by hand: both are the sheet's own sum
      const bonus =
        getModifier(mirela.attributes[mirela.spellcastingAbility!]) +
        getProficiencyBonus(mirela.level);
      expect(within(list).getAllByText(`+${bonus}`).length).toBeGreaterThan(0);
      expect(within(list).getByText(String(8 + bonus))).toBeInTheDocument();
      expect(within(list).queryByText(t.battle.fixedHint)).not.toBeInTheDocument();
      const slot = mirela.spellSlots!['1'];
      expect(
        within(list).getByText(
          `${slot.max - slot.used} of ${slot.max} ${slot.max === 1 ? 'slot' : 'slots'} left`,
        ),
      ).toBeInTheDocument();
      // The demo sheet has no edition, so it doesn't follow its class (map decision 9): nothing is
      // said about preparing, and the spell not marked prepared is at hand, not behind a fold
      expect(within(list).queryByText(/^Not prepared/)).not.toBeInTheDocument();
      expect(within(list).getByText('Entangle')).toBeVisible();
      expect(within(list).getByText('Produce Flame')).toBeInTheDocument();
      // Damaged homebrew data: said, and nothing to roll
      const broken = within(list).getByText('Broken Bolt').closest('li')!;
      expect(within(broken).queryByRole('button')).not.toBeInTheDocument();
      expect(within(broken).getByText(messages.homebrew.invalidData)).toBeInTheDocument();
      // Its level can't be read: not among the cantrips, nor asking for a slot of "level 10"
      const unknown = within(list).getByRole('region', { name: messages.characters.levelUnknown });
      expect(unknown).toContainElement(broken);
      expect(within(unknown).queryByText(/slot/)).not.toBeInTheDocument();
    });

    it('lista que não veio: diz que falhou, nunca "nenhuma magia"', async () => {
      vi.mocked(rpgWorldApi.get).mockRejectedValue(new APIError('x', 500, { error: 'boom' }));
      renderBattle();
      await openGroup('spells');
      expect(await screen.findByRole('alert')).toHaveTextContent(t.battle.spellsLoadError);
      expect(screen.queryByText(t.battle.spellsEmpty)).not.toBeInTheDocument();

      vi.mocked(rpgWorldApi.get).mockResolvedValue(SPELLS);
      await userEvent.click(screen.getByRole('button', { name: messages.common.retry }));
      expect(await screen.findByText('Thunderwave')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      // The button is gone: the focus stays in the Battle, on the group's tab
      await waitFor(() =>
        expect(screen.getByRole('tab', { name: t.battle.groupNames.spells })).toHaveFocus(),
      );
    });

    it('lista vazia que falha ao atualizar continua vazia, não "carregando" para sempre', async () => {
      vi.mocked(rpgWorldApi.get).mockResolvedValue([]);
      const { queryClient } = renderBattle();
      await openGroup('spells');
      await screen.findByText(t.battle.spellsEmpty);

      vi.mocked(rpgWorldApi.get).mockRejectedValue(new APIError('x', 500, { error: 'boom' }));
      await act(async () => {
        await queryClient.refetchQueries({ queryKey: ['character-spells'] });
        // The query tells the screen on a timer: without this the old render would be checked
        await new Promise((resolve) => setTimeout(resolve, 20));
      });

      expect(screen.getByText(t.battle.spellsEmpty)).toBeInTheDocument();
      expect(screen.queryByText(t.battle.spellsLoading)).not.toBeInTheDocument();
    });

    it('o ataque de magia vai pela rota com a chave da magia e volta com o nome dela', async () => {
      vi.mocked(rpgWorldApi.post).mockResolvedValue(
        official({ what: `spell:${THUNDERWAVE}:attack`, type: 'attack', label: 'Thunderwave' }),
      );
      renderBattle();
      await openGroup('spells');
      const row = (await screen.findByText('Thunderwave')).closest('li')!;
      await userEvent.click(within(row).getByRole('button'));

      expect(posts()).toEqual([
        {
          characterId: 'mirela',
          target: 'self',
          what: `spell:${THUNDERWAVE}:attack`,
          mode: 'normal',
          requestId: expect.any(String),
        },
      ]);
      await total();
      expect(screen.getByTestId('roll-announcer')).toHaveTextContent(
        /^Spell attack: Thunderwave: 14$/,
      );
    });

    it('cura no espaço escolhido: 1d8 + SAB no 1º, 2d8 no 2º, pela rota e sem gastar', async () => {
      vi.mocked(rpgWorldApi.post).mockResolvedValue(
        official({
          what: `spell:${CURE}:healing:0:2`,
          type: 'damage',
          label: 'Cure Wounds',
          markers: undefined,
          total: 12,
          displayTotal: 12,
        }),
      );
      renderBattle();
      await openGroup('spells');
      const row = (await screen.findByText('Cure Wounds')).closest('li')!;
      // WIS 17: +3, once; no attack for a spell whose data has none
      expect(within(row).getByRole('button', { name: /^Healing 1d8\+3/ })).toBeInTheDocument();
      expect(within(row).queryByRole('button', { name: /^Spell attack/ })).not.toBeInTheDocument();
      expect(within(row).queryByText(t.battle.nextCritical)).not.toBeInTheDocument();

      await userEvent.click(within(row).getByRole('combobox', { name: t.battle.slotLevel }));
      await userEvent.click(screen.getByRole('option', { name: 'Level 2' }));
      await userEvent.click(within(row).getByRole('button', { name: /^Healing 2d8\+3/ }));

      expect(posts()).toEqual([
        expect.objectContaining({ what: `spell:${CURE}:healing:0:2`, mode: 'normal' }),
      ]);
      await total();
      expect(screen.getByTestId('roll-announcer')).toHaveTextContent(
        /^Healing: Cure Wounds, level 2: 12$/,
      );
      // Read only: the sheet's slots are as they were
      expect(
        within(screen.getByTestId('battle-spells')).getByText('4 of 4 slots left'),
      ).toBeInTheDocument();
    });

    it('truque: o dano pelo nível do personagem, e o crítico do ataque marca o dano daquela magia', async () => {
      vi.mocked(rpgWorldApi.post).mockResolvedValueOnce(
        official({
          what: `spell:${PRODUCE_FLAME}:attack`,
          type: 'attack',
          label: 'Produce Flame',
          markers: { natural20: true, natural1: false, critical: true },
        }),
      );
      renderBattle();
      await openGroup('spells');
      const row = (await screen.findByText('Produce Flame')).closest('li')!;
      expect(within(row).getByText('At character level 4')).toBeInTheDocument();
      expect(within(row).queryByRole('combobox')).not.toBeInTheDocument();
      await userEvent.click(within(row).getByRole('button', { name: /^Spell attack/ }));
      await total();

      const damage = await within(row).findByRole('button', {
        name: /^Fire damage 2d8,.*critical/,
      });
      expect(within(row).getByRole('checkbox', { name: t.battle.nextCritical })).toBeChecked();
      vi.mocked(rpgWorldApi.post).mockResolvedValueOnce(
        official({ what: `spell:${PRODUCE_FLAME}:damage:0:0`, type: 'damage', mode: 'critical' }),
      );
      await userEvent.click(damage);
      expect(posts().at(-1)).toMatchObject({
        what: `spell:${PRODUCE_FLAME}:damage:0:0`,
        mode: 'critical',
      });
    });

    it('crítico que passa do limite de dados do motor: avisa, em vez de oferecer uma rolagem que o servidor recusa', async () => {
      const COSMOS = 'dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000042';
      vi.mocked(rpgWorldApi.get).mockImplementation(async (url: string) => {
        if (url.includes('/spells')) {
          return [
            {
              id: COSMOS,
              name: 'Cosmic Ray',
              level: 1,
              homebrew: { updatedAt: '2026-12-14', archived: false },
              mechanics: {
                attack: 'ranged',
                effects: [{ kind: 'damage', damageType: 'force', formula: '51d6' }],
              },
            },
          ];
        }
        throw new APIError('x', 404, { error: 'roll_error_not_held' });
      });
      vi.mocked(rpgWorldApi.post).mockResolvedValueOnce(
        official({
          what: `spell:${COSMOS}:attack`,
          type: 'attack',
          label: 'Cosmic Ray',
          markers: { natural20: true, natural1: false, critical: true },
        }),
      );
      renderBattle();
      await openGroup('spells');
      const row = (await screen.findByText('Cosmic Ray')).closest('li')!;
      // Not a critical yet: 51d6 rolls
      expect(within(row).getByRole('button', { name: /^Force damage 51d6/ })).toBeInTheDocument();
      await userEvent.click(within(row).getByRole('button', { name: /^Spell attack/ }));
      await total();
      expect(await within(row).findByText(t.battle.criticalTooBig)).toBeInTheDocument();
      expect(within(row).queryByRole('button', { name: /^Force damage/ })).not.toBeInTheDocument();
    });

    it('truque numa ficha estragada abaixo do nível 1: diz o nível 1, o mesmo com que rola', async () => {
      state.sheet = { ...mirela, level: 0 };
      renderBattle();
      await openGroup('spells');
      const row = (await screen.findByText('Produce Flame')).closest('li')!;
      expect(within(row).getByText('At character level 1')).toBeInTheDocument();
      expect(within(row).getByRole('button', { name: /^Fire damage 1d8/ })).toBeInTheDocument();
    });

    it('salvaguarda sem dano: a CD, o atributo e o que o sucesso faz; nada a rolar, e o texto à mão', async () => {
      renderBattle();
      await openGroup('spells');
      const row = (await screen.findByText('Entangle')).closest('li')!;
      // WIS +3, proficiency +2: DC 13
      expect(
        within(row).getByText('DC 13, Strength save, nothing on a success'),
      ).toBeInTheDocument();
      expect(within(row).queryByRole('button')).not.toBeInTheDocument();
      await userEvent.click(within(row).getByText(t.battle.spellText));
      expect(within(row).getByText(/Grasping weeds/)).toBeVisible();
    });

    it('magia sem mecânica: só o ataque, como antes, e diz que o resto é em Dados', async () => {
      renderBattle();
      await openGroup('spells');
      const row = (await screen.findByText('Thunderwave')).closest('li')!;
      expect(within(row).getByText(t.battle.noMechanics)).toBeInTheDocument();
      expect(
        within(row)
          .getAllByRole('button')
          .map((b) => b.getAttribute('aria-label')),
      ).toEqual([expect.stringMatching(/^Spell attack/)]);
    });

    it('no demo, a cura rola aqui com o atributo da ficha', async () => {
      die = localD20(5);
      state.isDemo = true;
      renderBattle();
      await openGroup('spells');
      const row = (await screen.findByText('Cure Wounds')).closest('li')!;
      await userEvent.click(within(row).getByRole('button', { name: /^Healing 1d8\+3/ }));
      await total();
      expect(rpgWorldApi.post).not.toHaveBeenCalled();
      // The die lands on 5: 5 + WIS 3
      expect(screen.getByTestId('roll-announcer')).toHaveTextContent(
        /^Healing: Cure Wounds, level 1: 8$/,
      );
    });

    it('no demo, o ataque de magia rola aqui com os números da ficha', async () => {
      die = localD20(12);
      state.isDemo = true;
      renderBattle();
      await openGroup('spells');
      const row = (await screen.findByText('Thunderwave')).closest('li')!;
      await userEvent.click(within(row).getByRole('button'));
      await total();
      expect(rpgWorldApi.post).not.toHaveBeenCalled();
      expect(screen.getByTestId('roll-announcer')).toHaveTextContent(
        /^Spell attack: Thunderwave: \d+$/,
      );
    });
  });

  it('no demo: sem destino, e a rolagem é local desde o primeiro toque', async () => {
    die = localD20(12);
    state.isDemo = true;
    renderBattle();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText(t.battle.demoLocal)).toBeInTheDocument();
    await rollStealth();
    await total();
    expect(screen.getByText(t.result.local)).toBeInTheDocument();
    expect(rpgWorldApi.post).not.toHaveBeenCalled();
    expect(screen.getByTestId('roll-announcer')).toHaveTextContent(/^Stealth: -?\d+$/);
  });

  it('rola pela rota para "só para mim" e mostra o resultado, sem falar de mesa', async () => {
    vi.mocked(rpgWorldApi.post).mockResolvedValue(official({ mode: 'advantage' }));
    renderBattle();
    await userEvent.click(screen.getByRole('radio', { name: t.battle.modes.advantage }));
    await rollStealth();
    expect(posts()).toEqual([
      {
        characterId: 'mirela',
        target: 'self',
        what: 'skill:stealth',
        mode: 'advantage',
        requestId: expect.any(String),
      },
    ]);
    expect(await total()).toHaveTextContent('14');
    expect(screen.queryByText(t.result.notPublished)).not.toBeInTheDocument();
    expect(screen.getByTestId('roll-announcer')).toHaveTextContent('Stealth: 14');
  });

  it('rápido: nada conta o resultado antes de o dado pousar', async () => {
    localStorage.setItem('rpgworld:roll-look:u1', 'quick');
    state.targets = [TABLE_A];
    let answer!: (roll: PrivateRoll) => void;
    vi.mocked(rpgWorldApi.post).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderBattle();
    await rollStealth();
    // The party's event comes first, then the answer
    act(() => state.onPartyRoll!(event({ rollId: 'r1', total: 14, displayTotal: 14 })));
    await act(async () => answer(official({ target: 'party:p1', published: true })));
    expect(screen.queryByTestId('roll-total')).not.toBeInTheDocument();
    expect(screen.getByTestId('roll-announcer')).toBeEmptyDOMElement();
    expect(history()).toHaveTextContent(t.history.empty);
    expect(await total()).toHaveTextContent('14');
    expect(JSON.parse(localStorage.getItem('rpgworld:rolls:u1')!).entries).toHaveLength(1);
  });

  it('outra aba da conta anota a rolagem que ainda está no ar aqui: o número não aparece antes', async () => {
    localStorage.setItem('rpgworld:roll-look:u1', 'quick');
    state.targets = [TABLE_A];
    vi.mocked(rpgWorldApi.post).mockReturnValue(new Promise(() => {}));
    renderBattle();
    await rollStealth();
    const entries = [
      {
        ...event({ displayTotal: 19 }),
        id: 'r9',
        at: Date.now(),
        origin: 'party',
        who: {},
        local: false,
      },
    ];
    act(() => {
      localStorage.setItem('rpgworld:rolls:u1', JSON.stringify({ v: 1, entries }));
      window.dispatchEvent(new StorageEvent('storage', { key: 'rpgworld:rolls:u1' }));
    });
    expect(history()).not.toHaveTextContent('19');
  });

  it('a resposta que chega depois de trocar de ficha aparece no histórico da outra', async () => {
    let answer!: (roll: PrivateRoll) => void;
    vi.mocked(rpgWorldApi.post).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { unmount } = renderBattle();
    await rollStealth();
    unmount();
    renderBattle();
    expect(history()).toHaveTextContent(t.history.empty);
    await act(async () => answer(official()));
    expect(history()).toHaveTextContent('14');
  });

  it('a rolagem de outra pessoa entra no histórico na hora, sem esperar a minha', async () => {
    localStorage.setItem('rpgworld:roll-look:u1', 'quick');
    state.targets = [TABLE_A];
    vi.mocked(rpgWorldApi.post).mockReturnValue(new Promise(() => {}));
    renderBattle();
    await rollStealth();
    act(() => state.onPartyRoll!(event({ actorId: 'u2', requestId: 'theirs', displayTotal: 8 })));
    expect(history()).toHaveTextContent('8');
  });

  it('mudar de aba no meio da rolagem: o resultado está lá na volta, uma vez só', async () => {
    let answer!: (roll: PrivateRoll) => void;
    vi.mocked(rpgWorldApi.post).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { rerender } = renderBattle();
    await rollStealth();
    rerender(tree(false));
    await act(async () => answer(official()));
    rerender(tree());
    expect(await total()).toHaveTextContent('14');
    expect(JSON.parse(localStorage.getItem('rpgworld:rolls:u1')!).entries).toHaveLength(1);
    expect(rpgWorldApi.post).toHaveBeenCalledTimes(1);
  });

  it('sair da ficha no meio da rolagem: o resultado vai para o histórico', async () => {
    localStorage.setItem('rpgworld:roll-look:u1', 'quick');
    let answer!: (roll: PrivateRoll) => void;
    vi.mocked(rpgWorldApi.post).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { unmount } = renderBattle();
    await rollStealth();
    unmount();
    await act(async () => answer(official()));
    expect(JSON.parse(localStorage.getItem('rpgworld:rolls:u1')!).entries).toMatchObject([
      { id: 'r1', origin: 'own', displayTotal: 14 },
    ]);
  });

  describe('página recarregada no meio da rolagem', () => {
    it('acha a rolagem e mostra, sem rolar outra; o dano vem logo abaixo', async () => {
      vi.mocked(rpgWorldApi.post).mockReturnValue(new Promise(() => {}));
      const { unmount } = renderBattle();
      await userEvent.click(screen.getByRole('button', { name: /^To hit/ }));
      unmount();
      const { requestId, what } = posts()[0];
      vi.mocked(rpgWorldApi.get).mockResolvedValue(official({ what, type: 'attack' }));
      renderBattle();
      expect(await total()).toHaveTextContent('14');
      expect(rpgWorldApi.get).toHaveBeenCalledExactlyOnceWith(
        `/api/rolls?requestId=${requestId}`,
        expect.anything(),
      );
      expect(rpgWorldApi.post).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole('button', { name: new RegExp(`^${t.battle.rollDamage}`) }),
      ).toBeInTheDocument();
      expect(sessionStorage).toHaveLength(0);
    });

    it('sem resposta guardada, diz que não sabe', async () => {
      vi.mocked(rpgWorldApi.post).mockReturnValue(new Promise(() => {}));
      const { unmount } = renderBattle();
      await rollStealth();
      unmount();
      renderBattle();
      expect(await screen.findByRole('alert')).toHaveTextContent(t.result.unknownSelf);
      expect(screen.queryByTestId('roll-total')).not.toBeInTheDocument();
    });

    it('uma rolagem que já terminou não volta', async () => {
      vi.mocked(rpgWorldApi.post).mockResolvedValue(official());
      const { unmount } = renderBattle();
      await rollStealth();
      await total();
      unmount();
      renderBattle();
      expect(screen.getByText(t.panel.idle)).toBeInTheDocument();
      expect(rpgWorldApi.get).not.toHaveBeenCalled();
    });
  });

  describe('vantagem e desvantagem', () => {
    const advantage = () => screen.getByRole('radio', { name: t.battle.modes.advantage });
    const normal = () => screen.getByRole('radio', { name: t.battle.modes.normal });

    it('vale para um d20 e volta para normal; um dado sem d20 não gasta', async () => {
      vi.mocked(rpgWorldApi.post).mockResolvedValue(official());
      renderBattle();
      await userEvent.click(advantage());
      expect(screen.getByText('Next d20: Advantage')).toBeInTheDocument();
      await openGroup('dice');
      await userEvent.click(screen.getByRole('button', { name: 'd6, roll' }));
      await total();
      expect(posts()[0].mode).toBe('normal');
      expect(advantage()).toBeChecked();
      await rollStealth();
      expect(posts()[1].mode).toBe('advantage');
      expect(normal()).toBeChecked();
    });

    it('volta a ficar escolhida quando não houve resultado', async () => {
      vi.mocked(rpgWorldApi.post).mockRejectedValue(
        new APIError('x', 429, { error: 'roll_error_rate_limited', retryAfter: 3 }),
      );
      renderBattle();
      await userEvent.click(advantage());
      await rollStealth();
      await screen.findByRole('alert');
      expect(advantage()).toBeChecked();
    });

    it('resposta perdida e depois encontrada: foi gasta', async () => {
      lostAnswer();
      renderBattle();
      await userEvent.click(advantage());
      await rollStealth();
      const check = await screen.findByRole('button', { name: t.result.check });
      expect(advantage()).toBeChecked();
      vi.mocked(rpgWorldApi.get).mockResolvedValue(official({ mode: 'advantage' }));
      await userEvent.click(check);
      await total();
      expect(normal()).toBeChecked();
    });
  });

  it('uma mesa com o personagem em combate vem marcada, e a rolagem vai para ela', async () => {
    state.targets = [TABLE_A];
    vi.mocked(rpgWorldApi.post).mockResolvedValue(
      official({ target: 'party:p1', published: true }),
    );
    renderBattle();
    expect(screen.getByRole('combobox')).toHaveTextContent('Table A');
    await userEvent.click(screen.getByRole('button', { name: /^Initiative .* for Table A$/ }));
    expect(posts()[0]).toMatchObject({ target: 'party:p1', what: 'initiative' });
  });

  it('a mesa escolhida que sai da lista: só para mim, mesmo com outra mesa em combate, e não volta sozinha', async () => {
    const tableA = { ...TABLE_A, combat: false, inCombat: false };
    const tableB = { partyId: 'p2', name: 'Table B', gm: false, combat: true, inCombat: true };
    state.targets = [tableA, tableB];
    const { rerender } = renderBattle();
    const target = () => screen.getByRole('combobox');
    act(() => target().focus());
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{ArrowUp}{Enter}');
    expect(target()).toHaveTextContent('Table A');

    state.targets = [tableB];
    rerender(tree());
    await waitFor(() => expect(target()).toHaveTextContent(t.target.self));
    expect(screen.getByText(t.target.removed.replace('{name}', 'Table A'))).toBeInTheDocument();

    // Back on the list later: it is not marked again by itself
    state.targets = [tableA, tableB];
    rerender(tree());
    expect(target()).toHaveTextContent(t.target.self);
  });

  it('recusa (4xx): a mensagem, sem procurar resposta nem rolar neste aparelho', async () => {
    vi.mocked(rpgWorldApi.post).mockRejectedValue(
      new APIError('roll_error_forbidden', 403, { error: 'roll_error_forbidden' }),
    );
    renderBattle();
    await rollStealth();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      messages.common.errors.roll_error_forbidden,
    );
    expect(screen.queryByRole('button', { name: t.result.rollLocally })).not.toBeInTheDocument();
    expect(rpgWorldApi.get).not.toHaveBeenCalled();
  });

  describe('resposta perdida', () => {
    const unknown = t.result.unknownParty.replace('{name}', 'Table A');

    it('não diz que nada foi rolado, e nunca pede de novo sozinha', async () => {
      state.targets = [TABLE_A];
      lostAnswer();
      renderBattle();
      await rollStealth();
      expect(await screen.findByRole('alert')).toHaveTextContent(unknown);
      await screen.findByRole('button', { name: t.result.check });
      expect(rpgWorldApi.get).toHaveBeenCalledExactlyOnceWith(
        `/api/rolls?requestId=${posts()[0].requestId}`,
        expect.anything(),
      );
      await userEvent.click(screen.getByRole('button', { name: t.result.rollLocally }));
      expect(await screen.findByText(t.result.local)).toBeInTheDocument();
      expect(rpgWorldApi.post).toHaveBeenCalledTimes(1);
    });

    it('procurar sem achar diz o que isso quer dizer', async () => {
      lostAnswer();
      renderBattle();
      await rollStealth();
      const check = await screen.findByRole('button', { name: t.result.check });
      expect(screen.queryByText(t.result.notFound)).not.toBeInTheDocument();
      await userEvent.click(check);
      expect(await screen.findByText(t.result.notFound)).toBeInTheDocument();
    });

    it('rolar neste aparelho não desfaz a vantagem escolhida depois', async () => {
      lostAnswer();
      renderBattle();
      await userEvent.click(screen.getByRole('radio', { name: t.battle.modes.advantage }));
      await rollStealth();
      await screen.findByRole('button', { name: t.result.check });
      const other = screen.getByRole('radio', { name: t.battle.modes.disadvantage });
      await userEvent.click(other);
      await userEvent.click(screen.getByRole('button', { name: t.result.rollLocally }));
      await total();
      expect(other).toBeChecked();
    });

    it('um crítico recuperado depois de outro ataque não marca o dano', async () => {
      lostAnswer();
      renderBattle();
      await userEvent.click(screen.getByRole('button', { name: /^To hit/ }));
      await screen.findByRole('button', { name: t.result.check });
      let found!: (roll: PrivateRoll) => void;
      vi.mocked(rpgWorldApi.get).mockReturnValue(new Promise((resolve) => (found = resolve)));
      await userEvent.click(screen.getByRole('button', { name: t.result.check }));
      const attack = { type: 'attack', what: posts()[0].what } as const;
      const markers = { natural20: false, natural1: false, critical: false };
      vi.mocked(rpgWorldApi.post).mockResolvedValue(official({ ...attack, rollId: 'r2', markers }));
      await userEvent.click(screen.getByRole('button', { name: /^Initiative/ }));
      await total();
      await act(async () =>
        found(official({ ...attack, markers: { ...markers, natural20: true, critical: true } })),
      );
      expect(screen.getByRole('checkbox', { name: t.battle.nextCritical })).not.toBeChecked();
    });

    it('de volta à rede, procura a resposta sozinha', async () => {
      lostAnswer();
      renderBattle();
      await rollStealth();
      await screen.findByRole('button', { name: t.result.check });
      vi.mocked(rpgWorldApi.get).mockResolvedValue(official());
      const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      act(() => void window.dispatchEvent(new Event('offline')));
      online.mockReturnValue(true);
      act(() => void window.dispatchEvent(new Event('online')));
      expect(await total()).toHaveTextContent('14');
      expect(rpgWorldApi.post).toHaveBeenCalledTimes(1);
      online.mockRestore();
    });

    it('o próprio evento que chega depois é o resultado oficial, e a iniciativa pode ir para o combate', async () => {
      state.targets = [TABLE_A];
      lostAnswer();
      renderBattle();
      await userEvent.click(screen.getByRole('button', { name: /^Initiative/ }));
      await screen.findByRole('button', { name: t.result.check });
      act(() => state.onPartyRoll!(event({ what: 'initiative', displayTotal: 17, total: 17 })));
      expect(await total()).toHaveTextContent('17');
      expect(screen.queryByText(unknown)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: t.apply.button })).toBeInTheDocument();
    });

    it('o ataque do NPC, que a mesa vê sem nome, volta com o nome para quem rolou', async () => {
      state.targets = [TABLE_A];
      lostAnswer();
      renderBattle();
      await userEvent.click(screen.getByRole('button', { name: /^To hit/ }));
      await screen.findByRole('button', { name: t.result.check });
      act(() =>
        state.onPartyRoll!(
          event({ characterId: null, what: 'action:undisclosed:attack', type: 'attack' }),
        ),
      );
      expect(await total()).toHaveTextContent('19');
      expect(screen.getByRole('heading', { name: 'Attack: Scimitar (melee)' })).toBeInTheDocument();
    });

    it('um evento meu de outro pedido não vira a resposta', async () => {
      state.targets = [TABLE_A];
      lostAnswer();
      renderBattle();
      await rollStealth();
      await screen.findByRole('button', { name: t.result.check });
      act(() => state.onPartyRoll!(event({ requestId: 'another-device' })));
      expect(screen.getByRole('alert')).toHaveTextContent(unknown);
      expect(history()).toHaveTextContent('19');
    });
  });

  it('um segundo toque com a rolagem a caminho não pede de novo nem gasta o modo', async () => {
    let answer!: (roll: PrivateRoll) => void;
    vi.mocked(rpgWorldApi.post).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderBattle();
    await rollStealth();
    const button = screen.getByRole('button', { name: /^Stealth/ });
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(screen.getByRole('radio', { name: t.battle.modes.advantage }));
    await userEvent.click(button);
    expect(rpgWorldApi.post).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('radio', { name: t.battle.modes.advantage })).toBeChecked();
    await act(async () => answer(official()));
    expect(await total()).toHaveTextContent('14');
  });

  it('acerto crítico: o dano vem logo abaixo, já crítico, e vale só para aquela ação', async () => {
    vi.mocked(rpgWorldApi.post).mockImplementation(async (_url, body) => {
      const { what, mode } = body as { what: string; mode: PrivateRoll['mode'] };
      const attack = what.endsWith(':attack');
      return official({
        rollId: what,
        what,
        mode,
        type: attack ? 'attack' : 'damage',
        markers: attack ? { natural20: true, natural1: false, critical: true } : undefined,
      });
    });
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /^To hit/ }));
    expect(await screen.findByText(t.result.critical, { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByTestId('roll-announcer')).toHaveTextContent(`. ${t.result.critical}`);
    await userEvent.click(
      screen.getByRole('button', { name: new RegExp(`^${t.battle.rollCriticalDamage} 2d6`) }),
    );
    // Its button went away with the attack's result; the keyboard stays in the panel
    expect(screen.getByTestId('roll-panel')).toHaveFocus();
    await waitFor(() => expect(posts()[1]).toMatchObject({ mode: 'critical' }));
    expect(posts()[1].what).toMatch(/:damage:0$/);
  });

  it('aplicar ao combate: só na iniciativa oficial para a mesa com o personagem no combate', async () => {
    state.targets = [TABLE_A];
    vi.mocked(rpgWorldApi.post).mockResolvedValue(
      official({ what: 'initiative', target: 'party:p1', published: true }),
    );
    const { unmount } = renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /^Initiative/ }));
    expect(await screen.findByRole('button', { name: t.apply.button })).toBeInTheDocument();
    unmount();

    // Only for me: nothing to apply
    state.targets = [{ ...TABLE_A, inCombat: false }];
    vi.mocked(rpgWorldApi.post).mockResolvedValue(official({ what: 'initiative' }));
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /^Initiative/ }));
    await total();
    expect(screen.queryByRole('button', { name: t.apply.button })).not.toBeInTheDocument();
  });

  it('escondida só existe na mesa que a pessoa mestra, e o dano a seguir também vai escondido', async () => {
    state.targets = [TABLE_A];
    const { unmount } = renderBattle();
    expect(screen.queryByRole('checkbox', { name: /^Hidden/ })).not.toBeInTheDocument();
    unmount();

    state.targets = [{ ...TABLE_A, gm: true }];
    vi.mocked(rpgWorldApi.post).mockImplementation(async (_, body) =>
      official({
        what: (body as { what: string }).what,
        type: 'attack',
        target: 'party:p1',
        hidden: true,
      }),
    );
    renderBattle();
    await userEvent.click(screen.getByRole('checkbox', { name: /^Hidden/ }));
    await userEvent.click(screen.getByRole('button', { name: /^To hit .* hidden$/ }));
    await total();
    await userEvent.click(screen.getByRole('button', { name: /^Roll damage/ }));
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts()).toEqual([
      expect.objectContaining({ target: 'party:p1', hidden: true }),
      expect.objectContaining({ target: 'party:p1', hidden: true }),
    ]);
    localStorage.clear();
  });

  it('a local nunca oferece aplicar ao combate', async () => {
    state.targets = [TABLE_A];
    lostAnswer();
    renderBattle();
    await userEvent.click(screen.getByRole('button', { name: /^Initiative/ }));
    await userEvent.click(await screen.findByRole('button', { name: t.result.rollLocally }));
    expect(await screen.findByText(t.result.local)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.apply.button })).not.toBeInTheDocument();
  });
});

describe('BattleView: a mochila que não chegou', () => {
  afterEach(() => (backpack.value = null));
  // A sheet with no saved actions: everything it attacks with comes from the backpack
  const unarmed = () => (state.sheet = { ...mirela, actions: [] });

  it('carregando não é "nenhum ataque ainda"', () => {
    unarmed();
    backpack.value = { inventory: undefined, isLoading: true };
    renderBattle();

    expect(screen.queryByText(t.battle.attacksEmpty)).not.toBeInTheDocument();
    state.sheet = null;
  });

  it('a falha também não, e deixa tentar de novo', async () => {
    const refetch = vi.fn();
    unarmed();
    backpack.value = { inventory: undefined, failed: true, refetch };
    renderBattle();

    const attacks = within(screen.getByRole('tabpanel'));
    expect(attacks.getByRole('alert')).toHaveTextContent(t.battle.attacksLoadError);
    expect(screen.queryByText(t.battle.attacksEmpty)).not.toBeInTheDocument();
    await userEvent.click(attacks.getByRole('button', { name: messages.common.retry }));
    expect(refetch).toHaveBeenCalledOnce();
    state.sheet = null;
  });
});

import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { srdClass } from '@tests/helpers/class-content';
import { renderWithProviders } from '@tests/helpers/render';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { rpgWorldApi } from '@client';

import { RestButtons } from '@frontend/components/character/rest/RestButtons';
import CombatStatsSection from '@frontend/components/character/stats/CombatStatsSection';
import {
  CharacterProvider,
  useCharacterActions,
  useCharacterMeta,
  useCharacterState,
} from '@frontend/context/CharacterContext';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import { separatePactSlots, setPactUsed } from '@shared/systems/dnd5e/pact-slots';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

// The pact slots' move against the real provider and a small server that checks the revision: what
// one lost request, a tap in between or a second device leave behind.

vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'c1' }) }));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));
vi.mock('@client', () => ({
  rpgWorldApi: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));
vi.mock('@frontend/hooks/useSheetSource', async (original) => ({
  ...(await original<object>()),
  useSheetSource: () => ({
    readOnly: false,
    embedded: false,
    pagesPath: '/x',
    apiPath: '/api/characters/c1',
  }),
}));

const api = vi.mocked(rpgWorldApi);
const KEY = 'class:warlock:pact-slots';
type Stored = DnD5eCharacter & { revision: number };

const server = {
  stored: {} as Stored,
  /** How many of the next PUTs fail with a 500. */
  failNext: 0,
  /** PUTs wait here while it is an array. */
  held: null as (() => void)[] | null,
  getDelay: 0,
};

/** What moves the revision, as `private.character_sheet_fields` counts it: no spent counts. */
const draftFields = ({ ac, spellSlots, resources }: Stored) =>
  JSON.stringify([
    ac,
    Object.entries(spellSlots ?? {}).map(([level, { max }]) => [level, max]),
    Object.entries(resources ?? {})
      .map(([key, { used: _, ...rest }]) => [key, rest] as const)
      .filter(([, rest]) => Object.keys(rest).length > 0),
  ]);

const ROWS = { '1': { max: 4, used: 1 }, '3': { max: 3, used: 1 } };

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(server, { failNext: 0, held: null, getDelay: 0 });
  server.stored = {
    ...createDnD5eCharacter('owner', 'Morrigan'),
    id: 'c1',
    class: 'warlock',
    edition: '2014',
    level: 5,
    hpMax: 30,
    hpCurrent: 30,
    revision: 0,
    // A maximum of her own (3, the class gives 2): losing the pact state would lose it too
    spellSlots: structuredClone(ROWS),
  };
  api.get.mockImplementation(async (url: string) => {
    if (url.includes('content/classes')) return srdClass('2014', 'warlock');
    const now = structuredClone(server.stored);
    if (server.getDelay) await new Promise((resolve) => setTimeout(resolve, server.getDelay));
    return now;
  });
  api.put.mockImplementation(async (_url, body) => {
    const { updates, revision } = structuredClone(body) as {
      updates: Partial<DnD5eCharacter>;
      revision?: number;
    };
    const fails = server.failNext > 0;
    if (fails) server.failNext -= 1;
    if (server.held) await new Promise<void>((resolve) => server.held!.push(resolve));
    if (fails) throw Object.assign(new Error('x'), { status: 500 });
    const before = server.stored;
    if (revision !== undefined && revision !== before.revision) {
      throw Object.assign(new Error('x'), { status: 409, data: { code: 'conflict' } });
    }
    const next = {
      ...before,
      ...updates,
      resources: { ...before.resources, ...updates.resources },
    };
    const moved = draftFields(next) !== draftFields(before);
    server.stored = { ...next, revision: before.revision + (moved ? 1 : 0) };
    return { id: 'c1', revision: server.stored.revision };
  });
});

const sheet = {} as {
  actions: ReturnType<typeof useCharacterActions>;
  state: ReturnType<typeof useCharacterState>;
  meta: ReturnType<typeof useCharacterMeta>;
};
function Sheet() {
  const actions = useCharacterActions();
  const state = useCharacterState();
  const meta = useCharacterMeta();
  Object.assign(sheet, { actions, state, meta });
  if (!state.character) return null;
  return (
    <>
      <RestButtons />
      <CombatStatsSection />
    </>
  );
}

const button = (name: string) => screen.findByRole('button', { name });
const tap = async (name: string) => userEvent.click(await button(name));
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));
async function release() {
  const held = server.held!;
  server.held = null;
  held.forEach((go) => go());
  await settle();
}
/** The action button of the last toast of a kind ("Try again", "Undo"). */
const toastAction = (kind: 'error' | 'success', index = -1) =>
  (
    vi.mocked(toast[kind]).mock.calls.at(index)![1] as unknown as {
      action: { onClick: () => void };
    }
  ).action.onClick;
async function press(action: () => void) {
  act(() => void action());
  await settle();
}

async function open() {
  renderWithProviders(
    <CharacterProvider>
      <Sheet />
    </CharacterProvider>,
  );
  await button('Separate pact slots');
}

const slotsIn = ({ spellSlots, resources }: DnD5eCharacter) => ({
  spellSlots,
  pact: resources?.[KEY],
});
/** The server and the screen agree on both pools. */
function expectSlots(expected: { spellSlots?: object; pact: unknown }) {
  expect(slotsIn(server.stored)).toEqual(expected);
  expect(slotsIn(sheet.state.character!)).toEqual(expected);
}
const pact = (used: number) => ({ used, overrides: { max: 3 }, hidden: false });
const TOGETHER = { used: 0, hidden: true };

/** The next Save of an ordinary edit goes through: the sheet has the server's revision. */
async function expectNextSaveLands() {
  act(() => sheet.actions.update({ ac: 17 }));
  await act(() => sheet.actions.save());
  expect(sheet.meta.conflict).toBe(false);
  expect(server.stored.ac).toBe(17);
}

describe('separar com uma falha no meio: tudo ou nada', () => {
  it('toque duplo separa uma vez só', async () => {
    await open();
    await userEvent.dblClick(await button('Separate pact slots'));
    await settle();
    expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('falha, "Tentar de novo" e o Salvar seguinte (B)', async () => {
    await open();
    server.failNext = 1;
    await tap('Separate pact slots');
    await settle();
    expectSlots({ spellSlots: ROWS, pact: undefined });
    expect(toast.success).not.toHaveBeenCalled();

    await press(toastAction('error'));
    expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
    // The retry is the whole operation: it says so, and offers Undo
    expect(toast.success).toHaveBeenCalledTimes(1);
    await expectNextSaveLands();
  });

  it('enquanto salva, nada muda na tela e os espaços não se gastam (C, D)', async () => {
    await open();
    server.held = [];
    server.failNext = 1;
    await tap('Separate pact slots');

    const notice = screen.getByRole('region', { name: 'Separate your pact slots?' });
    expect(notice).toHaveAttribute('aria-busy', 'true');
    expect(await button('Separate pact slots')).toHaveAttribute('aria-busy', 'true');
    expect(await button('Keep as it is')).toBeDisabled();
    expect(await button('Level 1 slot 1, available')).toBeDisabled();
    expect(await button('Level 3 slot 1, available')).toBeDisabled();
    expect(screen.queryByText('Pact · Lv 3')).not.toBeInTheDocument();
    await tap('Configure magic system');
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('button', { name: 'Increase: Lv 1' })).toBeDisabled();
    expect(dialog.getByRole('button', { name: 'Separate pact slots' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');

    await release();
    expectSlots({ spellSlots: ROWS, pact: undefined });
    await waitFor(async () => expect(await button('Separate pact slots')).toBeEnabled());
  });

  // The buttons are off, but an Undo or an offer in a toast still saves: it waits and reads the sheet
  it.each([
    [
      'um espaço comum (C)',
      (c: DnD5eCharacter) => ({
        spellSlots: { ...c.spellSlots, '1': { max: 4, used: 2 } },
      }),
      { spellSlots: { ...ROWS, '1': { max: 4, used: 2 } }, pact: undefined },
    ],
    [
      'um espaço de pacto (D)',
      setPactUsed(srdClass('2014', 'warlock'), () => 2),
      { spellSlots: ROWS, pact: undefined },
    ],
  ])(
    'a separação falha com %s salvo no meio: nenhuma linha se perde nem dobra',
    async (_, patch, expected) => {
      await open();
      server.held = [];
      server.failNext = 1;
      await tap('Separate pact slots');
      act(() => void sheet.actions.saveNow(patch));
      await release();
      expectSlots(expected);
    },
  );

  it('falha, gasta um comum, e só então "Tentar de novo" (E)', async () => {
    await open();
    server.failNext = 1;
    await tap('Separate pact slots');
    await settle();
    await tap('Level 1 slot 1, available');
    await settle();
    await press(toastAction('error'));
    expectSlots({ spellSlots: { '1': { max: 4, used: 2 } }, pact: pact(1) });
  });

  it('desfazer que falha, e "Tentar de novo" (I)', async () => {
    await open();
    await tap('Separate pact slots');
    await settle();
    server.failNext = 1;
    await press(toastAction('success'));
    expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });

    await press(toastAction('error'));
    expectSlots({ spellSlots: ROWS, pact: TOGETHER });
    await expectNextSaveLands();
  });

  it('"Deixar como está" que falha continua perguntando, e "Tentar de novo" responde', async () => {
    await open();
    server.failNext = 1;
    await tap('Keep as it is');
    await settle();
    expect(await button('Keep as it is')).toBeEnabled();
    await press(toastAction('error'));
    expectSlots({ spellSlots: ROWS, pact: TOGETHER });
  });

  it('"Tentar de novo" com edições por salvar ainda funciona, e elas ficam', async () => {
    await open();
    server.failNext = 1;
    await tap('Separate pact slots');
    await settle();
    act(() => sheet.actions.update({ ac: 17 }));
    await press(toastAction('error'));
    expect(slotsIn(server.stored)).toEqual({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
    expect(sheet.state).toMatchObject({ isDirty: true, character: { ac: 17 } });
    await expectNextSaveLands();
  });
});

describe('toques no meio do caminho', () => {
  it('um toque logo depois não deixa a ficha com a revisão velha (F)', async () => {
    await open();
    server.getDelay = 100;
    await tap('Separate pact slots');
    await tap('Level 3 pact slot 1, available');
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    server.getDelay = 0;
    expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(2) });
    await expectNextSaveLands();
  });

  it('um toque que ainda salvava vai junto: a separação parte da ficha depois dele', async () => {
    await open();
    server.held = [];
    await tap('Level 3 slot 1, available');
    await tap('Separate pact slots');
    await release();
    expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(2) });
  });

  it('Desfazer do descanso durante a separação espera por ela', async () => {
    await open();
    await tap('Long rest');
    await tap('Recover');
    await settle();
    server.held = [];
    await tap('Separate pact slots');
    act(() => void toastAction('success')());
    await release();
    // The rest's slots are another row now: that part stays, the pact isn't undone with it
    expectSlots({ spellSlots: { '1': { max: 4, used: 0 } }, pact: pact(0) });
  });

  it('o PV que falha durante a separação volta sozinho; o pacto fica', async () => {
    await open();
    server.held = [];
    await tap('Separate pact slots');
    server.failNext = 1;
    await tap('Lose 1 HP');
    await release();
    expect(sheet.state.character?.hpCurrent).toBe(30);
    expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
  });

  it('um espaço de pacto que falha, com o PV ainda salvando desde antes, volta ao que era', async () => {
    await open();
    const held: (() => void)[] = [];
    server.held = held;
    await tap('Separate pact slots');
    await tap('Lose 1 HP');
    held[0]();
    await settle();
    server.held = null;
    await tap('Level 3 pact slot 1, available');
    server.failNext = 1;
    held[1]();
    await settle();
    expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
    expect(sheet.state.character?.hpCurrent).toBe(29);
  });

  it('"Tentar de novo" de um espaço gasto antes não traz a linha de volta', async () => {
    await open();
    server.failNext = 1;
    await tap('Level 1 slot 1, available');
    await settle();
    const retryTap = toastAction('error');
    await tap('Separate pact slots');
    await settle();
    await press(retryTap);
    expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
  });

  it('um espaço de um nível ainda não salvo entra no rascunho, com o nível', async () => {
    await open();
    act(() =>
      sheet.actions.update((c) => ({ spellSlots: { ...c.spellSlots, '2': { max: 1, used: 0 } } })),
    );
    await tap('Level 2 slot 1, available');
    await settle();
    expect(api.put).not.toHaveBeenCalled();
    expect(sheet.state.character?.spellSlots?.['2']).toEqual({ max: 1, used: 1 });
    await expectNextSaveLands();
    expect(server.stored.spellSlots?.['2']).toEqual({ max: 1, used: 1 });
  });
});

describe('um segundo aparelho com a ficha velha', () => {
  /** The other device answered yes and spent: this one still shows the invitation. */
  const separatedElsewhere = (spellSlots: DnD5eCharacter['spellSlots'], state: object) => {
    server.stored = {
      ...server.stored,
      revision: 1,
      spellSlots,
      resources: { [KEY]: state as { used: number } },
    };
  };

  it.each(['Separate pact slots', 'Keep as it is'])(
    '"%s" não passa por cima da resposta de lá: avisa, e Recarregar mostra a ficha (G2, G3)',
    async (answer) => {
      await open();
      separatedElsewhere({ '1': { max: 4, used: 3 } }, pact(2));
      const there = slotsIn(server.stored);
      await tap(answer);
      await settle();

      expect(slotsIn(server.stored)).toEqual(there);
      expect(screen.getByRole('alert')).toHaveTextContent(
        'This sheet changed somewhere else. Reload to see the current version.',
      );
      expect(await button(answer)).toBeDisabled();
      expect(toast.success).not.toHaveBeenCalled();

      await tap('Reload');
      await settle();
      expectSlots(there);
      expect(screen.getByText('Pact · Lv 3')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await expectNextSaveLands();
    },
  );

  it('também quando não havia linha para mover, e só a resposta mudou', async () => {
    server.stored.spellSlots = { '1': ROWS['1'] };
    await open();
    const mine = { ...server.stored };
    // The other device's yes, through the same server
    await api.put('/api/characters/c1', {
      updates: separatePactSlots(srdClass('2014', 'warlock'))(mine),
      revision: 0,
    });
    const there = slotsIn(server.stored);
    await tap('Keep as it is');
    await settle();
    expect(slotsIn(server.stored)).toEqual(there);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});

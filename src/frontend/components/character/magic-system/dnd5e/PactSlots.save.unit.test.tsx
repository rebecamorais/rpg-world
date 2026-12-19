import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { srdClass } from '@tests/helpers/class-content';
import { renderWithProviders } from '@tests/helpers/render';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { rpgWorldApi } from '@client';

import { EditionCard } from '@frontend/components/character/resources/EditionCard';
import { RestButtons } from '@frontend/components/character/rest/RestButtons';
import CombatStatsSection from '@frontend/components/character/stats/CombatStatsSection';
import {
  CharacterProvider,
  useCharacterActions,
  useCharacterMeta,
  useCharacterState,
} from '@frontend/context/CharacterContext';

import { createDnD5eCharacter } from '@shared/systems/dnd5e/factory';
import {
  separatePactSlots,
  setPactUsed,
  withoutStalePactWrites,
} from '@shared/systems/dnd5e/pact-slots';
import { type PlayChanges, applyPlay } from '@shared/systems/dnd5e/play-changes';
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
    // The sheet's other cards read the inventory too (the automatic AC does): an empty one, not the sheet
    if (url.includes('/inventory')) return { containers: [], items: [] };
    const now = structuredClone(server.stored);
    if (server.getDelay) await new Promise((resolve) => setTimeout(resolve, server.getDelay));
    return now;
  });
  api.put.mockImplementation(async (_url, body) => {
    const sent = structuredClone(body) as {
      updates: Partial<DnD5eCharacter>;
      play?: PlayChanges;
      revision?: number;
    };
    const { revision, play } = sent;
    let { updates } = sent;
    const fails = server.failNext > 0;
    if (fails) server.failNext -= 1;
    if (server.held) await new Promise<void>((resolve) => server.held!.push(resolve));
    if (fails) throw Object.assign(new Error('x'), { status: 500 });
    const before = server.stored;
    if (revision !== undefined && revision !== before.revision) {
      throw Object.assign(new Error('x'), { status: 409, data: { code: 'conflict' } });
    }
    // As the use case: a save that doesn't say where it started can't move the pact slots
    if (revision === undefined) {
      updates = withoutStalePactWrites(before, updates, srdClass('2014', 'warlock'));
    }
    const updated = {
      ...before,
      ...updates,
      resources: { ...before.resources, ...updates.resources },
    };
    const spent = play ? applyPlay(updated, play) : {};
    const next = {
      ...updated,
      ...spent,
      resources: { ...updated.resources, ...spent.resources },
    };
    const moved = draftFields(next) !== draftFields(before);
    server.stored = { ...next, revision: before.revision + (moved ? 1 : 0) };
    // As the API answers (characters.api.ts): the spent state only to a save with no revision
    const { revision: now, level, spellSlots, spellPoints, hitDice, resources } = server.stored;
    if (revision !== undefined) return { id: 'c1', revision: now };
    return structuredClone({
      ...{ id: 'c1', revision: now, level },
      ...{ spellSlots, spellPoints, hitDice, resources },
    });
  });
});

const sheet = {} as {
  actions: ReturnType<typeof useCharacterActions>;
  state: ReturnType<typeof useCharacterState>;
  meta: ReturnType<typeof useCharacterMeta>;
};
function Sheet({ edition = false }: { edition?: boolean }) {
  const actions = useCharacterActions();
  const state = useCharacterState();
  const meta = useCharacterMeta();
  Object.assign(sheet, { actions, state, meta });
  if (!state.character) return null;
  return (
    <>
      <RestButtons />
      <CombatStatsSection />
      {edition && <EditionCard classId="warlock" />}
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

async function open({ edition = false } = {}) {
  renderWithProviders(
    <CharacterProvider>
      <Sheet edition={edition} />
    </CharacterProvider>,
  );
  await button(edition ? '2014' : 'Separate pact slots');
}

const slotsIn = ({ spellSlots, resources }: DnD5eCharacter) => ({
  spellSlots,
  pact: resources?.[KEY],
});
/** The server and the screen agree on both pools. */
/** Waits for it: under load the requests take longer than a settle. */
async function expectSlots(expected: { spellSlots?: object; pact: unknown }) {
  await waitFor(() => {
    expect(slotsIn(server.stored)).toEqual(expected);
    expect(slotsIn(sheet.state.character!)).toEqual(expected);
  });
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
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('falha, "Tentar de novo" e o Salvar seguinte (B)', async () => {
    await open();
    server.failNext = 1;
    await tap('Separate pact slots');
    await settle();
    await expectSlots({ spellSlots: ROWS, pact: undefined });
    expect(toast.success).not.toHaveBeenCalled();

    await press(toastAction('error'));
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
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
    expect(dialog.getByRole('group', { busy: true })).toHaveAccessibleDescription(
      'Saving a change to the slots. The settings come back once it is saved.',
    );
    expect(dialog.getByRole('button', { name: 'Increase: Lv 1' })).toBeDisabled();
    expect(dialog.getByRole('button', { name: 'Separate pact slots' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');

    await release();
    await expectSlots({ spellSlots: ROWS, pact: undefined });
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
      await expectSlots(expected);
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
    await expectSlots({ spellSlots: { '1': { max: 4, used: 2 } }, pact: pact(1) });
  });

  it('desfazer que falha, e "Tentar de novo" (I)', async () => {
    await open();
    await tap('Separate pact slots');
    await settle();
    server.failNext = 1;
    await press(toastAction('success'));
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });

    await press(toastAction('error'));
    await expectSlots({ spellSlots: ROWS, pact: TOGETHER });
    await expectNextSaveLands();
  });

  it('"Deixar como está" que falha continua perguntando, e "Tentar de novo" responde', async () => {
    await open();
    server.failNext = 1;
    await tap('Keep as it is');
    await settle();
    expect(await button('Keep as it is')).toBeEnabled();
    await press(toastAction('error'));
    await expectSlots({ spellSlots: ROWS, pact: TOGETHER });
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
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(2) });
    await expectNextSaveLands();
  });

  it('um toque que ainda salvava vai junto: a separação parte da ficha depois dele', async () => {
    await open();
    server.held = [];
    await tap('Level 3 slot 1, available');
    await tap('Separate pact slots');
    await release();
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(2) });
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
    await expectSlots({ spellSlots: { '1': { max: 4, used: 0 } }, pact: pact(0) });
  });

  it('o PV que falha durante a separação volta sozinho; o pacto fica', async () => {
    await open();
    server.held = [];
    await tap('Separate pact slots');
    server.failNext = 1;
    await tap('Lose 1 HP');
    await release();
    expect(sheet.state.character?.hpCurrent).toBe(30);
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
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
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
    expect(sheet.state.character?.hpCurrent).toBe(29);
  });

  it('um toque que ainda salvava e falha não entra na linha de pacto', async () => {
    await open();
    server.held = [];
    server.failNext = 1;
    await tap('Level 3 slot 1, available');
    await tap('Separate pact slots');
    await release();
    await settle();
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
  });

  it('uma busca lenta, do Salvar de antes, não traz a ficha velha de volta', async () => {
    await open();
    server.getDelay = 150;
    act(() => sheet.actions.update({ ac: 17 }));
    await act(() => sheet.actions.save());
    await tap('Separate pact slots');
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    server.getDelay = 0;
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
    act(() => sheet.actions.update({ ac: 18 }));
    await act(() => sheet.actions.save());
    expect(sheet.meta.conflict).toBe(false);
  });

  it('"Tentar de novo" de um espaço gasto antes vale se a separação falhar', async () => {
    await open();
    server.failNext = 1;
    await tap('Level 1 slot 1, available');
    await settle();
    const retryTap = toastAction('error');
    server.failNext = 1;
    await tap('Separate pact slots');
    await settle();
    await press(retryTap);
    await expectSlots({ spellSlots: { ...ROWS, '1': { max: 4, used: 2 } }, pact: undefined });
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
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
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

describe('edição escolhida com um Salvar a caminho', () => {
  it('espera por ele: nada de "mudou em outro aparelho"', async () => {
    server.stored.edition = undefined;
    await open({ edition: true });
    server.held = [];
    act(() => sheet.actions.update({ ac: 17 }));
    act(() => void sheet.actions.save());
    await settle();
    await tap('2014');
    await release();
    await settle();
    expect(sheet.meta.conflict).toBe(false);
    expect(server.stored).toMatchObject({ edition: '2014', ac: 17 });
  });

  it('o aviso de outro aparelho fica com a barra quando há edições, e o foco volta ao cartão', async () => {
    server.stored.edition = undefined;
    await open({ edition: true });
    server.stored = { ...server.stored, name: 'Elsewhere', revision: 1 };
    await tap('2014');
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent('This sheet changed somewhere else');
    act(() => sheet.actions.update({ ac: 17 }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    act(() => sheet.actions.discard());
    await settle();
    // Discarding after a conflict reloads: the card is there again, enabled
    await waitFor(async () => expect(await button('2014')).toBeEnabled());

    server.stored = { ...server.stored, name: 'Again', revision: 2 };
    await tap('2014');
    await settle();
    await tap('Reload');
    await waitFor(async () => expect(await button('2014')).toHaveFocus());
  });
});

describe('um segundo aparelho com a ficha velha', () => {
  it('um toque que o servidor não guardou: a ficha é lida de novo, e diz por quê', async () => {
    await open();
    server.stored = {
      ...server.stored,
      revision: 1,
      spellSlots: { '1': ROWS['1'] },
      resources: { [KEY]: pact(2) },
    };
    await tap('Level 3 slot 1, available');
    await settle();
    expect(toast).toHaveBeenCalledWith(
      'This sheet changed on another device. It now shows the current version.',
      expect.anything(),
    );
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(2) });
    expect(screen.getByText('Pact · Lv 3')).toBeInTheDocument();
  });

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
      await expectSlots(there);
      expect(screen.getByText('Pact · Lv 3')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await expectNextSaveLands();
    },
  );

  it('separar parte do que o outro aparelho gastou, mesmo sem a revisão mudar (S1)', async () => {
    await open();
    // A spent slot doesn't move the revision: only a fresh read knows it
    server.stored.spellSlots = { ...ROWS, '3': { max: 3, used: 2 } };
    await tap('Separate pact slots');
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(2) });
    await expectNextSaveLands();
  });

  it('o que mudou lá sem subir a revisão aparece junto com a separação', async () => {
    await open();
    server.stored.hpCurrent = 12;
    await tap('Separate pact slots');
    await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
    expect(sheet.state.character!.hpCurrent).toBe(12);
    await expectNextSaveLands();
    expect(server.stored.hpCurrent).toBe(12);
  });

  it('um descanso enquanto a separação lê a ficha: ela lê de novo e parte dele', async () => {
    await open();
    server.getDelay = 100;
    await tap('Separate pact slots');
    await tap('Long rest');
    await tap('Recover');
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    server.getDelay = 0;
    await expectSlots({ spellSlots: { '1': { max: 4, used: 0 } }, pact: pact(0) });
  });

  it('descanso longo com tudo inteiro aqui devolve também o espaço gasto no outro aparelho', async () => {
    const full = { '1': { max: 4, used: 0 }, '3': { max: 3, used: 0 } };
    server.stored.spellSlots = structuredClone(full);
    await open();
    server.stored.spellSlots = { ...full, '1': { max: 4, used: 2 } };
    await tap('Long rest');
    await tap('Recover');
    await waitFor(() => expect(server.stored.spellSlots).toEqual(full));
  });

  describe('a página ainda mostra o pacto separado, e lá eles voltaram para os comuns', () => {
    const ROW_BACK = { '1': ROWS['1'], '3': { max: 3, used: 1 } };
    const REJOINED = { used: 0, hidden: true };

    async function rejoinedElsewhere() {
      await open();
      await tap('Separate pact slots');
      await expectSlots({ spellSlots: { '1': ROWS['1'] }, pact: pact(1) });
      server.stored = {
        ...server.stored,
        revision: server.stored.revision + 1,
        spellSlots: structuredClone(ROW_BACK),
        resources: { [KEY]: REJOINED },
      };
    }
    async function expectReadAgain(expected: { spellSlots: object; pact: unknown }) {
      await waitFor(() =>
        expect(toast).toHaveBeenCalledWith(
          'This sheet changed on another device. It now shows the current version.',
          expect.anything(),
        ),
      );
      await expectSlots(expected);
      expect(screen.queryByText('Pact · Lv 3')).not.toBeInTheDocument();
    }

    it('um espaço de pacto gasto não separa de novo (B1 a)', async () => {
      await rejoinedElsewhere();
      await tap('Level 3 pact slot 1, available');
      await expectReadAgain({ spellSlots: ROW_BACK, pact: REJOINED });
    });

    it('um descanso curto não separa de novo (B1 b)', async () => {
      await rejoinedElsewhere();
      await tap('Short rest');
      await tap('Recover');
      await expectReadAgain({ spellSlots: ROW_BACK, pact: REJOINED });
    });

    it('um espaço comum gasto não apaga a linha que voltou (B1 c)', async () => {
      await rejoinedElsewhere();
      await tap('Level 1 slot 2, available');
      await expectReadAgain({
        spellSlots: { ...ROW_BACK, '1': { max: 4, used: 2 } },
        pact: REJOINED,
      });
    });
  });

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

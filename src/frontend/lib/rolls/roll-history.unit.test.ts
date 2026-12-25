import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  HISTORY_LIMIT,
  type HistoryEntry,
  browserStorage,
  clearAllRollStorage,
  clearRollStorage,
  historyKey,
  rollHistory,
} from './roll-history';

const DAY = 24 * 60 * 60 * 1000;
/** The test clock: every entry near it is fresh. */
const T = 10 * DAY;

/** An in-memory Storage, like the browser's. */
function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, String(value)),
    removeItem: (key) => void values.delete(key),
    clear: () => values.clear(),
  };
}

const entry = (id: string, at: number, over: Partial<HistoryEntry> = {}): HistoryEntry => ({
  id,
  at,
  origin: 'own',
  local: false,
  who: {},
  what: 'skill:stealth',
  type: 'check',
  mode: 'normal',
  parts: [],
  total: 10,
  displayTotal: 10,
  ...over,
});

const setup = (storage: Storage | null = memoryStorage(), now = 10 * DAY) => {
  let clock = now;
  const history = rollHistory(
    () => storage,
    historyKey('user-1'),
    () => clock,
  );
  return { history, storage, tick: (ms: number) => (clock += ms) };
};

describe('roll-history', () => {
  it('grava e lê, a mais nova primeiro', () => {
    const { history } = setup();
    history.add(entry('a', T - 2));
    history.add(entry('b', T - 1));
    expect(history.read().entries.map((e) => e.id)).toEqual(['b', 'a']);
    expect(history.read().available).toBe(true);
  });

  it('a 101ª entrada tira a mais velha', () => {
    const { history } = setup();
    for (let i = 0; i <= HISTORY_LIMIT; i++) history.add(entry(`r${i}`, T - 1000 + i));
    const { entries } = history.read();
    expect(entries).toHaveLength(HISTORY_LIMIT);
    expect(entries.at(-1)!.id).toBe('r1');
  });

  it('entrada de 7 dias e 1 ms sai ao ler e ao gravar', () => {
    const { history, storage } = setup();
    history.add(entry('old', 10 * DAY - 7 * DAY - 1));
    history.add(entry('new', 10 * DAY - 7 * DAY));
    expect(history.read().entries.map((e) => e.id)).toEqual(['new']);
    expect(storage!.getItem(historyKey('user-1'))).not.toContain('"old"');
  });

  it('a resposta privada e o evento do canal com o mesmo rollId viram uma, nas duas ordens', () => {
    const own = entry('r1', T - 5, { warnings: [{ code: 'weapon-not-proficient' }] });
    const party = entry('r1', T - 4, { origin: 'party', who: { actor: 'Ana' } });

    const first = setup();
    first.history.add(own);
    first.history.add(party);
    expect(first.history.read().entries).toEqual([own]);

    const second = setup();
    second.history.add(party);
    second.history.add(own);
    expect(second.history.read().entries).toEqual([own]);
  });

  it('an older roll arriving late is listed after the newer one', () => {
    const { history } = setup();
    history.add(entry('new', T));
    history.add(entry('old', T - 1000, { origin: 'party' }));
    expect(history.read().entries.map((e) => e.id)).toEqual(['new', 'old']);
  });

  it('a revealed hidden roll saved again stays revealed (no second reveal offered)', () => {
    const { history } = setup();
    const hidden = entry('r1', T, { hidden: true, receipt: { token: 't', until: T + DAY } });
    history.add(hidden);
    history.add({ ...hidden, revealed: true });
    expect(history.read().entries[0].revealed).toBe(true);
  });

  it('cada conta tem a sua chave; o demo também', () => {
    const storage = memoryStorage();
    rollHistory(() => storage, historyKey('user-1')).add(entry('a', Date.now()));
    expect(rollHistory(() => storage, historyKey('user-2')).read().entries).toEqual([]);
    expect(historyKey(null)).toBe('rpgworld:rolls:demo');
  });

  it('JSON quebrado e versão desconhecida recomeçam vazio, sem lançar', () => {
    const storage = memoryStorage();
    storage.setItem(historyKey('user-1'), '{not json');
    expect(setup(storage).history.read().entries).toEqual([]);
    storage.setItem(historyKey('user-1'), JSON.stringify({ v: 2, entries: [entry('a', 1)] }));
    expect(setup(storage).history.read().entries).toEqual([]);
    storage.setItem(historyKey('user-1'), JSON.stringify({ v: 1, entries: 'nope' }));
    expect(setup(storage).history.read().entries).toEqual([]);
  });

  it('localStorage que lança no acesso, no getItem ou no setItem: nada sai para fora', () => {
    const blocked = rollHistory(() => {
      throw new Error('SecurityError');
    }, historyKey('user-1'));
    expect(blocked.read()).toEqual({ entries: [], available: false });
    expect(() => blocked.add(entry('a', 1))).not.toThrow();

    const broken = memoryStorage();
    broken.getItem = () => {
      throw new Error('denied');
    };
    expect(setup(broken).history.read().available).toBe(false);

    const full = memoryStorage();
    full.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    const { history } = setup(full);
    expect(() => history.add(entry('a', 10 * DAY))).not.toThrow();
    expect(history.read().available).toBe(false);
  });

  it('histórico ainda vazio: disponível, e ler não grava nada', () => {
    const storage = memoryStorage();
    const setItem = vi.spyOn(storage, 'setItem');
    expect(setup(storage).history.read()).toEqual({ entries: [], available: true });
    expect(setItem).not.toHaveBeenCalled();
  });

  it('ler só regrava quando alguma entrada saiu', () => {
    const { history, storage, tick } = setup();
    history.add(entry('a', T));
    const setItem = vi.spyOn(storage!, 'setItem');
    expect(history.read().entries).toHaveLength(1);
    expect(setItem).not.toHaveBeenCalled();

    tick(7 * DAY + 1);
    expect(history.read().entries).toEqual([]);
    expect(setItem).toHaveBeenCalledOnce();
    expect(storage!.getItem(historyKey('user-1'))).toBe(JSON.stringify({ v: 1, entries: [] }));
  });

  it('versão desconhecida não é lida nem com entradas recentes, e ler não a apaga', () => {
    const storage = memoryStorage();
    const saved = JSON.stringify({ v: 2, entries: [entry('a', T)] });
    storage.setItem(historyKey('user-1'), saved);
    expect(setup(storage).history.read()).toEqual({ entries: [], available: true });
    expect(storage.getItem(historyKey('user-1'))).toBe(saved);
  });

  it('a cópia da mesa chegando de novo troca a anterior', () => {
    const { history } = setup();
    history.add(entry('r1', T - 1, { origin: 'party', displayTotal: 10 }));
    history.add(entry('r1', T - 1, { origin: 'party', displayTotal: 12 }));
    expect(history.read().entries.map((e) => e.displayTotal)).toEqual([12]);
  });

  it('sem localStorage nenhum: indisponível', () => {
    expect(setup(null).history.read()).toEqual({ entries: [], available: false });
  });
});

describe('recibo da escondida', () => {
  it('some quando vence; a rolagem fica', () => {
    const receipt = { token: 'x', until: T + DAY };
    const storage = memoryStorage();
    const before = setup(storage, T).history;
    before.add(entry('a', T, { hidden: true, receipt }));
    expect(before.read().entries[0].receipt).toEqual(receipt);
    const [late] = setup(storage, T + DAY).history.read().entries;
    expect(late).toMatchObject({ id: 'a', hidden: true });
    expect(late).not.toHaveProperty('receipt');
  });
});

describe('mesa movimentada', () => {
  it('não empurra para fora a escondida que ainda se revela; a revelada sai como as outras', () => {
    const receipt = { token: 'x', until: T + DAY };
    const { history } = setup(memoryStorage(), T);
    history.add(entry('waiting', T - 2000, { hidden: true, receipt }));
    history.add(entry('shown', T - 1000, { hidden: true, receipt, revealed: true }));
    for (let i = 0; i < HISTORY_LIMIT; i++) history.add(entry(`p${i}`, T, { origin: 'party' }));
    const ids = history.read().entries.map(({ id }) => id);
    expect(ids).toHaveLength(HISTORY_LIMIT + 1);
    expect(ids).toContain('waiting');
    expect(ids).not.toContain('shown');
  });
});

describe('mesa movimentada, muitas escondidas', () => {
  it('guarda até 100 escondidas que ainda se revelam além das 100 mais novas; a 101ª sai', () => {
    const receipt = { token: 'x', until: T + DAY };
    const storage = memoryStorage();
    const waiting = Array.from({ length: HISTORY_LIMIT + 1 }, (_, i) =>
      entry(`w${i}`, T - 1000 - i, { hidden: true, receipt }),
    );
    const newest = Array.from({ length: HISTORY_LIMIT }, (_, i) =>
      entry(`p${i}`, T, { origin: 'party' }),
    );
    storage.setItem(
      historyKey('user-1'),
      JSON.stringify({ v: 1, entries: [...waiting, ...newest] }),
    );
    const ids = setup(storage, T)
      .history.read()
      .entries.map(({ id }) => id);
    expect(ids).toHaveLength(2 * HISTORY_LIMIT);
    expect(ids).toContain(`w${HISTORY_LIMIT - 1}`);
    expect(ids).not.toContain(`w${HISTORY_LIMIT}`);
  });
});

describe('browserStorage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fora do navegador não há storage; no navegador, é o localStorage', () => {
    vi.stubGlobal('window', undefined);
    expect(browserStorage()).toBeNull();
    const local = memoryStorage();
    vi.stubGlobal('window', { localStorage: local });
    expect(browserStorage()).toBe(local);
  });
});

describe('clearRollStorage', () => {
  it('apaga as chaves de histórico e de destino de todas as contas, e só elas', () => {
    const storage = memoryStorage();
    storage.setItem('rpgworld:rolls:user-1', '{}');
    storage.setItem('rpgworld:rolls:demo', '{}');
    storage.setItem('rpgworld:roll-target:user-2:c1', 'p');
    storage.setItem('rpgworld:roll-hidden:user-2:p1', '1');
    storage.setItem('rpgworld:theme', 'dark');
    clearRollStorage(() => storage);
    expect(storage.length).toBe(1);
    expect(storage.getItem('rpgworld:theme')).toBe('dark');
  });

  it('só um prefixo, quando pedido (o demo)', () => {
    const storage = memoryStorage();
    storage.setItem('rpgworld:rolls:demo', '{}');
    storage.setItem('rpgworld:rolls:user-1', '{}');
    clearRollStorage(() => storage, [historyKey(null)]);
    expect(storage.getItem('rpgworld:rolls:user-1')).toBe('{}');
    expect(storage.getItem('rpgworld:rolls:demo')).toBeNull();
  });

  it('não lança sem localStorage', () => {
    expect(() =>
      clearRollStorage(() => {
        throw new Error('blocked');
      }),
    ).not.toThrow();
  });
});

describe('clearAllRollStorage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('apaga o histórico, os destinos e as rolagens pendentes da aba, e só eles', () => {
    const local = memoryStorage();
    const session = memoryStorage();
    vi.stubGlobal('window', { localStorage: local, sessionStorage: session });
    local.setItem('rpgworld:rolls:user-1', '{}');
    local.setItem('rpgworld:roll-target:user-1:c1', 'p');
    local.setItem('rpgworld:roll-hidden:user-1:p1', '1');
    local.setItem('rpgworld:theme', 'dark');
    session.setItem('rpgworld:roll-pending:user-1:c1', '{}');
    session.setItem('rpgworld:other', 'x');

    clearAllRollStorage();

    expect(local.length).toBe(1);
    expect(local.getItem('rpgworld:theme')).toBe('dark');
    expect(session.length).toBe(1);
    expect(session.getItem('rpgworld:other')).toBe('x');
  });
});

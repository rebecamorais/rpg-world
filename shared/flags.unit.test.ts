import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();

// Same contract as the real adapter: the `flags` item, and an error when it or the key is missing
vi.mock('@flags-sdk/global-config', () => ({
  globalConfigAdapter: () => ({
    async decide({ key }: { key: string }) {
      const flags = await get('flags');
      if (!flags || !(key in flags)) throw new Error(`Flag "${key}" not found`);
      return flags[key];
    },
  }),
}));

const STORE = 'https://global-config.vercel.com/ecfg_test?token=t';

/** The flag module reads the store's variable when it loads: a fresh copy per environment. */
async function loadFlag(globalConfig: string, edgeConfig = '') {
  vi.stubEnv('GLOBAL_CONFIG', globalConfig);
  vi.stubEnv('EDGE_CONFIG', edgeConfig);
  vi.resetModules();
  return (await import('./flags')).maintenanceFlag;
}

const evaluate = (flag: Awaited<ReturnType<typeof loadFlag>>) =>
  flag(new Request('http://localhost/characters'));

describe('maintenanceFlag', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    get.mockReset();
  });

  // Dev, CI and the tests have no store: the site must stay up
  it('fica desligada sem GLOBAL_CONFIG nem EDGE_CONFIG, sem consultar o store', async () => {
    const flag = await loadFlag('');

    await expect(evaluate(flag)).resolves.toBe(false);
    expect(get).not.toHaveBeenCalled();
  });

  it('lê a chave maintenance do item flags', async () => {
    get.mockResolvedValue({ maintenance: true });
    const flag = await loadFlag(STORE);

    await expect(evaluate(flag)).resolves.toBe(true);
    expect(get).toHaveBeenCalledWith('flags');
  });

  // Stores connected before the rename to Global Config still come as EDGE_CONFIG
  it('lê o store pela variável antiga EDGE_CONFIG', async () => {
    get.mockResolvedValue({ maintenance: true });
    const flag = await loadFlag('', 'https://edge-config.vercel.com/ecfg_test?token=t');

    await expect(evaluate(flag)).resolves.toBe(true);
  });

  it.each([
    ['sem a chave', () => get.mockResolvedValue({})],
    ['sem o item flags', () => get.mockResolvedValue(undefined)],
    ['com o store fora do ar', () => get.mockRejectedValue(new Error('unreachable'))],
  ])('fica desligada %s', async (_case, arrange) => {
    arrange();
    const flag = await loadFlag(STORE);

    await expect(evaluate(flag)).resolves.toBe(false);
  });
});

// Every read counts against the plan's quota, and one page load runs the proxy some 20 times (the
// prefetch of each link on it)
describe('leituras do store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    get.mockReset();
  });

  it('lê uma vez só para várias requisições, juntas ou em seguida', async () => {
    get.mockResolvedValue({ maintenance: false });
    const flag = await loadFlag(STORE);

    await Promise.all(Array.from({ length: 20 }, () => evaluate(flag)));
    vi.advanceTimersByTime(59_000);
    await evaluate(flag);

    expect(get).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])('mudar para %s vale em até um minuto', async (value) => {
    get.mockResolvedValue({ maintenance: !value });
    const flag = await loadFlag(STORE);
    await expect(evaluate(flag)).resolves.toBe(!value);

    get.mockResolvedValue({ maintenance: value });
    vi.advanceTimersByTime(60_000);

    await expect(evaluate(flag)).resolves.toBe(value);
    expect(get).toHaveBeenCalledTimes(2);
  });

  // A failure kept for a minute would hold the maintenance screen off on a fresh instance
  it('não guarda uma leitura que falhou: a próxima requisição tenta de novo', async () => {
    get.mockRejectedValueOnce(new Error('unreachable'));
    const flag = await loadFlag(STORE);
    await expect(evaluate(flag)).resolves.toBe(false);

    get.mockResolvedValue({ maintenance: true });

    await expect(evaluate(flag)).resolves.toBe(true);
  });

  it('a rota de saúde, que é pública, também não lê a cada chamada', async () => {
    get.mockResolvedValue({ maintenance: false });
    const check = await loadCheck(STORE);

    await check();
    await check();

    expect(get).toHaveBeenCalledTimes(1);
  });
});

/** The health route's view of the same store: what the flag hides behind "off", it reports. */
async function loadCheck(globalConfig: string, edgeConfig = '') {
  vi.stubEnv('GLOBAL_CONFIG', globalConfig);
  vi.stubEnv('EDGE_CONFIG', edgeConfig);
  vi.resetModules();
  return (await import('./flags')).checkMaintenanceStore;
}

describe('checkMaintenanceStore', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    get.mockReset();
  });

  it.each([true, false])('passa quando o store devolve maintenance = %s', async (value) => {
    get.mockResolvedValue({ maintenance: value });
    const check = await loadCheck(STORE);

    await expect(check()).resolves.toBeUndefined();
    expect(get).toHaveBeenCalledWith('flags');
  });

  it.each([
    ['sem a chave', () => get.mockResolvedValue({})],
    ['sem o item flags', () => get.mockResolvedValue(undefined)],
    ['com o store fora do ar', () => get.mockRejectedValue(new Error('unreachable'))],
    // A typo the proxy reads as off: only `true` turns maintenance on
    ['com maintenance em texto', () => get.mockResolvedValue({ maintenance: 'true' })],
  ])('falha %s, onde a flag cairia em desligada sem avisar', async (_case, arrange) => {
    arrange();
    const check = await loadCheck(STORE);

    await expect(check()).rejects.toThrow();
  });

  it('lê o store pela variável antiga EDGE_CONFIG', async () => {
    get.mockRejectedValue(new Error('unreachable'));
    const check = await loadCheck('', 'https://edge-config.vercel.com/ecfg_test?token=t');

    await expect(check()).rejects.toThrow();
  });

  it('falha em produção sem store conectado: a manutenção não teria como ligar', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    const check = await loadCheck('');

    await expect(check()).rejects.toThrow(/No flag store/);
  });

  // Dev, CI and the tests have no store: nothing to check there
  it('passa sem GLOBAL_CONFIG nem EDGE_CONFIG, sem consultar o store', async () => {
    const check = await loadCheck('');

    await expect(check()).resolves.toBeUndefined();
    expect(get).not.toHaveBeenCalled();
  });
});

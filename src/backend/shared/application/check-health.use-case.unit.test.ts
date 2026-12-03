import { afterEach, describe, expect, it, vi } from 'vitest';

import { CheckHealthUseCase, HealthProbe } from './check-health.use-case';

const probe = (name: string, check: () => Promise<void>): HealthProbe => ({ name, check });
const ok = (name: string) => probe(name, async () => {});
const failing = (name: string, message = 'connection refused') =>
  probe(name, async () => {
    throw new Error(message);
  });

describe('CheckHealthUseCase', () => {
  afterEach(() => vi.useRealTimers());

  it('está saudável quando o banco e a flag respondem', async () => {
    const result = await new CheckHealthUseCase([ok('database'), ok('flag-store')]).execute();

    expect(result).toEqual({ healthy: true, failures: [] });
  });

  it('não está saudável quando o banco falha, e diz qual sonda caiu', async () => {
    const result = await new CheckHealthUseCase([failing('database'), ok('flag-store')]).execute();

    expect(result.healthy).toBe(false);
    expect(result.failures.map((f) => f.probe)).toEqual(['database']);
  });

  it('não está saudável quando o store da flag falha', async () => {
    const result = await new CheckHealthUseCase([
      ok('database'),
      failing('flag-store', 'Global Config item "flags" not found'),
    ]).execute();

    expect(result.healthy).toBe(false);
    expect(result.failures.map((f) => f.probe)).toEqual(['flag-store']);
  });

  it('roda as sondas ao mesmo tempo e junta as falhas de todas', async () => {
    const result = await new CheckHealthUseCase([
      failing('database'),
      failing('flag-store'),
    ]).execute();

    expect(result.failures.map((f) => f.probe)).toEqual(['database', 'flag-store']);
  });

  it('conta como falha a sonda que não responde a tempo', async () => {
    vi.useFakeTimers();
    const hanging = probe('database', () => new Promise<void>(() => {}));

    const pending = new CheckHealthUseCase([hanging, ok('flag-store')], 1000).execute();
    await vi.advanceTimersByTimeAsync(1000);
    const result = await pending;

    expect(result.healthy).toBe(false);
    expect(result.failures.map((f) => f.probe)).toEqual(['database']);
  });
});

/** One dependency the site can't work without, checked by the health route. */
export interface HealthProbe {
  readonly name: string;
  /** Resolves when the dependency answers; throws otherwise. */
  check(): Promise<void>;
}

export interface HealthFailure {
  probe: string;
  reason: unknown;
}

// Under the monitors' own timeouts (30s on the free plans): a hung database answers 503, not silence
const DEFAULT_TIMEOUT_MS = 5000;

/**
 * Runs every probe at once. Healthy only when all of them answer in time; the failures are for the
 * server log, never for the response.
 */
export class CheckHealthUseCase {
  constructor(
    private readonly probes: HealthProbe[],
    private readonly timeoutMs = DEFAULT_TIMEOUT_MS,
  ) {}

  async execute(): Promise<{ healthy: boolean; failures: HealthFailure[] }> {
    const results = await Promise.allSettled(
      this.probes.map((probe) => withTimeout(probe.check(), this.timeoutMs)),
    );
    const failures = results.flatMap((result, index) =>
      result.status === 'rejected'
        ? [{ probe: this.probes[index].name, reason: result.reason }]
        : [],
    );
    return { healthy: failures.length === 0, failures };
  }
}

function withTimeout(work: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`No answer in ${ms}ms`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

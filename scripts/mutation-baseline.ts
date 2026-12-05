/**
 * Runs Stryker and keeps test/mutation-baseline.json: the mutation score per module, with the
 * date, the tool versions and how long the run took (#305). The full report stays out of git
 * (reports/mutation/); this file is the small part worth comparing between runs.
 *
 *   npm run test:mutation:baseline
 *
 * Arguments go to Stryker as they are (`-- --concurrency 8`). A module is a context layer
 * (`src/backend/contexts/<context>/<layer>`) or one file of the D&D rules.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { writeFormatted } from './write-formatted';

export const REPORT_FILE = 'reports/mutation/mutation.json';
export const BASELINE_FILE = 'test/mutation-baseline.json';

export interface Report {
  files: Record<string, { mutants: { status: string }[] }>;
  config?: { concurrency?: number };
  framework?: { version?: string };
}

interface Counts {
  killed: number;
  survived: number;
  timeout: number;
  noCoverage: number;
}

const COUNT_BY_STATUS: Record<string, keyof Counts> = {
  Killed: 'killed',
  Survived: 'survived',
  Timeout: 'timeout',
  NoCoverage: 'noCoverage',
};

function moduleOf(file: string): string {
  const layer = /^src\/backend\/contexts\/[^/]+\/[^/]+/.exec(file);
  return layer ? layer[0] : file;
}

/** A timeout counts as detected, as in Stryker's own score. */
export type ModuleScore = Counts & { score: number | null };

function withScore(counts: Counts): ModuleScore {
  const total = counts.killed + counts.survived + counts.timeout + counts.noCoverage;
  const score = total === 0 ? null : (100 * (counts.killed + counts.timeout)) / total;
  return { ...counts, score: score === null ? null : Number(score.toFixed(2)) };
}

export function summarize(report: Report) {
  const modules: Record<string, Counts> = {};
  const all: Counts = { killed: 0, survived: 0, timeout: 0, noCoverage: 0 };
  for (const [file, { mutants }] of Object.entries(report.files)) {
    const counts = (modules[moduleOf(file)] ??= {
      killed: 0,
      survived: 0,
      timeout: 0,
      noCoverage: 0,
    });
    for (const { status } of mutants) {
      // Ignored mutants and compile errors are not part of the score
      const key = COUNT_BY_STATUS[status];
      if (!key) continue;
      counts[key] += 1;
      all[key] += 1;
    }
  }
  const sorted = Object.keys(modules).sort((a, b) => a.localeCompare(b));
  return {
    total: withScore(all),
    modules: Object.fromEntries(sorted.map((name) => [name, withScore(modules[name])])),
  };
}

/** Runs Stryker with the given arguments; exits with its status when it fails. */
export function runStryker(args: string[]): void {
  const run = spawnSync('npx', ['stryker', 'run', ...args], { stdio: 'inherit' });
  if (run.status !== 0) process.exit(run.status ?? 1);
}

const packageVersion = (name: string): string =>
  (JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8')) as { version: string })
    .version;

async function main() {
  const startedAt = Date.now();
  runStryker(process.argv.slice(2));
  const durationSeconds = Math.round((Date.now() - startedAt) / 1000);

  const report = JSON.parse(readFileSync(REPORT_FILE, 'utf8')) as Report;
  const baseline = {
    // The local day, not UTC's
    date: new Date().toLocaleDateString('sv-SE'),
    versions: {
      stryker: report.framework?.version ?? packageVersion('@stryker-mutator/core'),
      vitest: packageVersion('vitest'),
      node: process.version,
    },
    concurrency: report.config?.concurrency ?? null,
    durationSeconds,
    ...summarize(report),
  };
  await writeFormatted(BASELINE_FILE, JSON.stringify(baseline));
  console.log(`${BASELINE_FILE}: ${baseline.total.score}% in ${durationSeconds}s`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();

/**
 * Runs Stryker and compares the score of each module with test/mutation-baseline.json (#299).
 * Fails when a module drops more than TOLERANCE points, or when a module with mutants isn't in
 * the baseline yet. Runs on every PR (job `mutation` in .github/workflows/test.yml).
 *
 *   npm run test:mutation:check
 *
 * A drop is fixed with the test that kills the surviving mutant. When the drop is expected (code
 * removed, a module split), `npm run test:mutation:baseline` rewrites the baseline in the same PR,
 * where the diff shows each score that moved.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  BASELINE_FILE,
  type ModuleScore,
  REPORT_FILE,
  type Report,
  runStryker,
  summarize,
} from './mutation-baseline';

/** Points a module may lose before the check fails: room for a mutant that times out or not. */
const TOLERANCE = 2;

type Modules = Record<string, ModuleScore>;

interface Change {
  module: string;
  before: number;
  /** null: no mutant left to count (all ignored or gone), which hides the module from the check */
  after: number | null;
}

export function compareWithBaseline(baseline: Modules, current: Modules) {
  const dropped: Change[] = [];
  const raised: { module: string; before: number; after: number }[] = [];
  const added: { module: string; after: number }[] = [];
  for (const [module, { score: after }] of Object.entries(current)) {
    const before = baseline[module]?.score;
    if (after === null) {
      if (typeof before === 'number') dropped.push({ module, before, after });
      continue;
    }
    if (before === undefined || before === null) added.push({ module, after });
    else if (after < before - TOLERANCE) dropped.push({ module, before, after });
    else if (after > before) raised.push({ module, before, after });
  }
  return { ok: dropped.length === 0 && added.length === 0, dropped, raised, added };
}

export function formatComparison(result: ReturnType<typeof compareWithBaseline>): string {
  const lines: string[] = [];
  if (result.dropped.length === 0 && result.added.length === 0) {
    lines.push(`No module dropped more than ${TOLERANCE} points from ${BASELINE_FILE}.`);
  }
  if (result.dropped.length > 0) {
    lines.push(`Modules that dropped more than ${TOLERANCE} points:`);
    for (const { module, before, after } of result.dropped) {
      lines.push(`- ${module}: ${before} → ${after ?? 'no mutants'}`);
    }
  }
  if (result.added.length > 0) {
    lines.push(`Modules not in ${BASELINE_FILE} yet:`);
    for (const { module, after } of result.added) lines.push(`- ${module}: ${after}`);
  }
  if (!result.ok) {
    lines.push(
      'Add the test that kills the surviving mutants (npm run test:mutation shows them), or, ' +
        'when the change is expected, run npm run test:mutation:baseline and commit the baseline.',
    );
  }
  if (result.raised.length > 0) {
    lines.push('Modules that went up (npm run test:mutation:baseline records them):');
    for (const { module, before, after } of result.raised) {
      lines.push(`- ${module}: ${before} → ${after}`);
    }
  }
  return lines.join('\n');
}

function main() {
  runStryker(process.argv.slice(2));
  const report = JSON.parse(readFileSync(REPORT_FILE, 'utf8')) as Report;
  const baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) as { modules: Modules };
  const result = compareWithBaseline(baseline.modules, summarize(report).modules);
  const text = formatComparison(result);
  console.log(`\n${text}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Mutation testing\n\n${text}\n`);
  }
  if (!result.ok) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();

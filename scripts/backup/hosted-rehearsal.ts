/**
 * The steps of rehearse-hosted.sh that are easier here than in bash. Not a command of its own.
 *
 *   guard <address>              refuses a target that isn't the new project (hosted-target.ts)
 *   known                        exits 0 when this computer knows a project it already uses (production)
 *   redact                       copies stdin to stdout without secrets
 *   compare <folder>             compares before/ and after/ in it, and the two catalogs
 *   report <file>                writes the report; exits 1 when the rehearsal did not pass
 *
 * The target comes from the environment, and what it finds goes to the file in REHEARSAL_RESULTS.
 */
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';

import {
  type Comparison,
  compareData,
  compareHistory,
  compareManaged,
  compareRoles,
  compareSchema,
} from './dump-compare';
import { redact, refusal } from './hosted-target';
import { type CheckId, renderReport } from './rehearsal-report';
import { readTarget } from './rehearsal-target';

const [command, argument = ''] = process.argv.slice(2);
const repo = join(import.meta.dirname, '../..');
const results = process.env.REHEARSAL_RESULTS ?? '';
const record = (...fields: (string | number)[]) =>
  appendFileSync(results, `${fields.join('\t')}\n`);

function guard() {
  const target = readTarget(argument);
  const reason = refusal(target);
  if (reason) {
    console.error(`ERROR: ${reason}: nothing was sent`);
    process.exit(1);
  }
  console.log(
    target.knownRefs.length > 0
      ? 'The target is not a project this computer already uses.'
      : "This computer doesn't know the production project: only the check for an empty project protects it.",
  );
}

function compare() {
  const target = readTarget('');
  const read = (name: string) =>
    (['before', 'after'] as const).map((side) =>
      readFileSync(join(argument, side, name), 'utf8'),
    ) as [string, string];
  const show = (id: CheckId, { compared, problems, platform }: Comparison) => {
    // Nothing to compare is not the same as nothing different
    const passed = problems.length === 0 && compared > 0;
    record('check', id, passed ? 'pass' : 'fail', compared);
    record('platform', id === 'managed' ? 0 : platform.length);
    console.log(`  ${passed ? 'ok  ' : 'FAIL'}  ${id}: ${compared} compared`);
    for (const problem of problems.slice(0, 20)) console.log(`        ${redact(problem, target)}`);
    return passed;
  };

  const schema = compareSchema(...read('schema.sql'));
  show('schema', schema);
  const managed = compareManaged(...read('managed.catalog'));
  show('managed', managed);
  for (const name of managed.platform) record('object', name);
  show('data', compareData(...read('data.sql')));
  const migrations = readdirSync(join(repo, 'database/migrations')).filter((n) =>
    n.endsWith('.sql'),
  );
  show('history', compareHistory(...read('history.sql'), migrations));
  record('platform', compareRoles(...read('roles.sql')).platform.length);
}

function report() {
  const today = new Date().toLocaleDateString('sv-SE');
  const target = readTarget('');
  const { text: content, passed } = renderReport(
    readFileSync(results, 'utf8'),
    today,
    target.localStandIn,
  );
  // It can't hold a secret; if it ever does, nothing is written
  if (redact(content, target) !== content) throw new Error('the report has a secret in it');
  writeFileSync(argument, content);
  console.log(passed ? 'Hosted rehearsal passed.' : 'Hosted rehearsal FAILED.');
  process.exitCode = passed ? 0 : 1;
}

if (command === 'guard') guard();
else if (command === 'known') process.exitCode = readTarget('').knownRefs.length > 0 ? 0 : 1;
else if (command === 'redact')
  process.stdout.write(redact(await text(process.stdin), readTarget('')));
else if (command === 'compare') compare();
else if (command === 'report') report();
else throw new Error('usage: guard <address> | redact | compare <folder> | report <file>');

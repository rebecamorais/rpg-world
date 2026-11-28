/*
 * Runs the validator over Portuguese that people already approved: SRD 5.1 content and the app
 * messages. Every error here is a false positive of the validator or a known problem of the content.
 *
 *   npx tsx scripts/localization/adapters/rpgworld/approved.ts [--list]
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { Issue } from '../../core/contracts';
import { validate } from '../../validation/validate';
import { type SegmentKind, rpgworldProfile } from './profile';

const ROOT = path.resolve(import.meta.dirname, '../../../..');

const flatten = (value: unknown, prefix = '', out: Record<string, string> = {}) => {
  if (typeof value === 'string') out[prefix] = value;
  else if (value && typeof value === 'object')
    for (const [key, child] of Object.entries(value))
      flatten(child, prefix ? `${prefix}/${key}` : key, out);
  return out;
};
const read = (file: string) => flatten(JSON.parse(readFileSync(path.join(ROOT, file), 'utf8')));

export interface ApprovedPair {
  id: string;
  kind: SegmentKind;
  source: string;
  target: string;
}

/** Every approved pt string with its English source (same path, both non-empty). */
export function approvedPairs(): ApprovedPair[] {
  const sets: { prefix: string; kind: SegmentKind; en: string; pt: string }[] = [
    ...['spells', 'conditions', 'classes'].map((kind) => ({
      prefix: `srd-5.1/${kind}`,
      kind: 'rules' as const,
      en: `content/dnd5e/srd-5.1/i18n/en/${kind}.json`,
      pt: `content/dnd5e/srd-5.1/i18n/pt/${kind}.json`,
    })),
    { prefix: 'messages', kind: 'ui', en: 'messages/en.json', pt: 'messages/pt.json' },
  ];
  return sets.flatMap(({ prefix, kind, en, pt }) => {
    const source = read(en);
    return Object.entries(read(pt))
      .filter(([key, target]) => target.trim() && source[key]?.trim())
      .map(([key, target]) => ({ id: `${prefix}/${key}`, kind, source: source[key], target }));
  });
}

export interface Finding extends ApprovedPair {
  issues: Issue[];
}

export function runApproved() {
  const pairs = approvedPairs();
  const findings: Finding[] = pairs.map((pair) => ({
    ...pair,
    issues: validate({ source: pair.source, target: pair.target }, rpgworldProfile(pair.kind))
      .issues,
  }));
  const failing = findings.filter((f) => f.issues.some((i) => i.severity === 'error'));
  return { pairs, findings, failing };
}

// Known problems of the approved content (docs/discovery/localization-infrastructure/proposals/unit-conversion.md):
// English left between brackets ("1,5 metro [5 ft.]") carries the source numbers into the target.
const englishBrackets = (pair: ApprovedPair) =>
  [...pair.target.matchAll(/\[([^\]]*[A-Za-z][^\]]*)\]/g)].some(
    (m) => !pair.source.includes(`[${m[1]}]`),
  );

export type Cause = 'english-brackets' | 'glossary-decision' | 'other';

/** Why an error shows up on approved text: a known content problem, or something to read. */
export function causeOf(finding: Finding, issue: Issue): Cause {
  // The glossary decisions of 2026-11-27 came after this content (círculo, jogue, DM...).
  if (issue.check === 'glossary') return 'glossary-decision';
  if (['units', 'numbers', 'length'].includes(issue.check) && englishBrackets(finding))
    return 'english-brackets';
  return 'other';
}

const count = (issues: Issue[], severity: Issue['severity']) => {
  const map: Record<string, number> = {};
  for (const i of issues) if (i.severity === severity) map[i.check] = (map[i.check] ?? 0) + 1;
  return map;
};

if (import.meta.filename === process.argv[1]) {
  const { pairs, findings, failing } = runApproved();
  const all = findings.flatMap((f) => f.issues);
  for (const kind of ['rules', 'ui'] as const) {
    const n = pairs.filter((p) => p.kind === kind).length;
    const bad = failing.filter((f) => f.kind === kind).length;
    console.log(`${kind}: ${bad} of ${n} strings with an error (${((100 * bad) / n).toFixed(2)}%)`);
  }
  console.log(
    `total: ${failing.length} of ${pairs.length} (${((100 * failing.length) / pairs.length).toFixed(2)}%)`,
  );
  const causes = (f: Finding) =>
    new Set(f.issues.filter((i) => i.severity === 'error').map((i) => causeOf(f, i)));
  for (const cause of ['english-brackets', 'glossary-decision', 'other'] as const)
    console.log(
      `strings with a "${cause}" error: ${failing.filter((f) => causes(f).has(cause)).length}`,
    );
  const other = failing.filter((f) => causes(f).has('other'));
  console.log(
    `strings with an error not explained by a known content problem: ${other.length} of ${pairs.length} (${((100 * other.length) / pairs.length).toFixed(2)}%)`,
  );
  console.log('errors by check', count(all, 'error'));
  console.log('warnings by check', count(all, 'warning'));
  if (process.argv.includes('--list'))
    for (const f of failing)
      for (const i of f.issues.filter((x) => x.severity === 'error'))
        console.log(`${causeOf(f, i)}\t${f.id}\t${i.check}\t${i.message}`);
}

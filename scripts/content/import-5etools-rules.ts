/**
 * Imports the SRD rules glossary, actions and statuses from 5etools into content/dnd5e/srd-5.1/ and
 * srd-5.2/:
 *
 *   npm run content:rules
 *
 * - `rules.json`: the SRD 5.2 Rules Glossary (5etools `variantrules.json`). The SRD 5.1 has no
 *   glossary, so it has no `rules.json`.
 * - `actions.json`: Attack, Dash, Help… (5etools `actions.json`).
 * - `statuses.json`: Bloodied, Concentration, Surprised (`status` in `conditionsdiseases.json`).
 *
 * Only the PHB/XPHB entries 5etools marks as SRD (`srd`, `srd52`). Rewrites the rules data and the
 * English texts, keeping the 5etools tags in the text. Translations (i18n/<locale>/) come from
 * Weblate and are never touched, apart from creating an empty file for Portuguese the first time.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { type ZodType, z } from 'zod';

import {
  actionDataSchema,
  ruleDataSchema,
  ruleTextSchema,
  statusDataSchema,
} from '@shared/systems/dnd5e/content/rule.schema';

import { writeFormatted } from '../write-formatted';
import {
  type FiveToolsAction,
  type FiveToolsRule,
  type FiveToolsStatus,
  type RulesBook,
  isSrdRule,
  toAction,
  toRule,
  toStatus,
  unusedSrdFixes,
} from './5etools-rules';
import { VERSION, fetchJson } from './5etools-source';

const ROOT = path.join(import.meta.dirname, '../../content/dnd5e');

const write = (file: string, data: unknown) => writeFormatted(file, JSON.stringify(data));

async function writeFiles<D extends { id: string }>(
  book: RulesBook,
  file: string,
  schema: ZodType<D>,
  converted: { data: D; text: unknown }[],
) {
  const sorted = [...converted].sort((a, b) => a.data.id.localeCompare(b.data.id));
  const data = z.array(schema).parse(sorted.map((c) => c.data));
  const ids = new Set(data.map((d) => d.id));
  if (ids.size !== data.length) throw new Error(`${book}/${file}: two entries with the same id`);
  const texts = Object.fromEntries(sorted.map((c) => [c.data.id, ruleTextSchema.parse(c.text)]));

  const out = path.join(ROOT, book);
  await write(path.join(out, file), data);
  await write(path.join(out, 'i18n/en', file), texts);
  const pt = path.join(out, 'i18n/pt', file);
  if (!existsSync(pt)) await write(pt, {});
  return data.length;
}

async function main() {
  const [{ variantrule }, { action }, { status }] = await Promise.all([
    fetchJson<{ variantrule: FiveToolsRule[] }>('variantrules.json'),
    fetchJson<{ action: FiveToolsAction[] }>('actions.json'),
    fetchJson<{ status: FiveToolsStatus[] }>('conditionsdiseases.json'),
  ]);

  const counts: string[] = [];
  for (const book of ['srd-5.2', 'srd-5.1'] as const) {
    const srdRules = variantrule.filter((r) => isSrdRule(r, book));
    const srdActions = action.filter((a) => isSrdRule(a, book));
    const srdStatuses = status.filter((s) => isSrdRule(s, book));
    const unused = unusedSrdFixes(book, [
      ...srdRules.map(({ name }) => ({ kind: 'rule' as const, name })),
      ...srdActions.map(({ name }) => ({ kind: 'action' as const, name })),
      ...srdStatuses.map(({ name }) => ({ kind: 'status' as const, name })),
    ]);
    if (unused.length)
      throw new Error(`${book}: SRD fixes for entries 5etools no longer has: ${unused.join(', ')}`);

    const rules = srdRules.map((r) => toRule(r, book));
    const nRules = rules.length ? await writeFiles(book, 'rules.json', ruleDataSchema, rules) : 0;
    const nActions = await writeFiles(
      book,
      'actions.json',
      actionDataSchema,
      srdActions.map((a) => toAction(a, book)),
    );
    const nStatuses = await writeFiles(
      book,
      'statuses.json',
      statusDataSchema,
      srdStatuses.map((s) => toStatus(s, book)),
    );
    counts.push(`SRD ${book.slice(4)} ${nRules} rules, ${nActions} actions, ${nStatuses} statuses`);
  }
  console.log(`Rules: ${counts.join('; ')}, from 5etools ${VERSION}`);
}

await main();

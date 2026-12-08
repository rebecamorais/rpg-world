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
import {
  actionDataSchema,
  ruleDataSchema,
  ruleTextSchema,
  statusDataSchema,
} from '@shared/systems/dnd5e/content/rule.schema';

import { writeContentFiles } from './5etools-common';
import {
  type FiveToolsAction,
  type FiveToolsRule,
  type FiveToolsStatus,
  isSrdRule,
  toAction,
  toRule,
  toStatus,
  unusedSrdFixes,
} from './5etools-rules';
import { VERSION, fetchJson } from './5etools-source';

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
    const nRules = rules.length
      ? await writeContentFiles(book, 'rules.json', ruleDataSchema, ruleTextSchema, rules)
      : 0;
    const nActions = await writeContentFiles(
      book,
      'actions.json',
      actionDataSchema,
      ruleTextSchema,
      srdActions.map((a) => toAction(a, book)),
    );
    const nStatuses = await writeContentFiles(
      book,
      'statuses.json',
      statusDataSchema,
      ruleTextSchema,
      srdStatuses.map((s) => toStatus(s, book)),
    );
    counts.push(`SRD ${book.slice(4)} ${nRules} rules, ${nActions} actions, ${nStatuses} statuses`);
  }
  console.log(`Rules: ${counts.join('; ')}, from 5etools ${VERSION}`);
}

await main();

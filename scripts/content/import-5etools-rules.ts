/**
 * Imports the SRD rules glossary, actions, statuses and senses from 5etools into content/dnd5e/srd-5.1/ and
 * srd-5.2/:
 *
 *   npm run content:rules
 *
 * - `rules.json`: the SRD 5.2 Rules Glossary (5etools `variantrules.json`) and its Multiclassing;
 *   for the SRD 5.1, which has no glossary, its rules sections (Inspiration, Multiclassing, Cover,
 *   Resting…). The sections come from the text of the 5etools books (`data/book/`), see
 *   5etools-book-rules.ts.
 * - `actions.json`: Attack, Dash, Help… (5etools `actions.json`).
 * - `statuses.json`: Bloodied, Concentration, Surprised (`status` in `conditionsdiseases.json`).
 * - `senses.json`: Blindsight, Darkvision, Tremorsense, Truesight (5etools `senses.json`).
 *
 * Only the PHB/XPHB entries 5etools marks as SRD (`srd`, `srd52`), and for the SRD 5.1 the Monster
 * Manual's Tremorsense. Rewrites the rules data and the
 * English texts, keeping the 5etools tags in the text. Translations (i18n/<locale>/) come from
 * Weblate and are never touched, apart from creating an empty file for Portuguese the first time.
 */
import {
  actionDataSchema,
  ruleDataSchema,
  ruleTextSchema,
  senseDataSchema,
  statusDataSchema,
} from '@shared/systems/dnd5e/content/rule.schema';

import {
  type BookId,
  type FiveToolsBook,
  SRD_SECTIONS,
  toSectionRule,
  unusedSectionFixes,
} from './5etools-book-rules';
import { writeContentFiles } from './5etools-common';
import {
  type FiveToolsAction,
  type FiveToolsRule,
  type FiveToolsSense,
  type FiveToolsStatus,
  isSrdRule,
  isSrdSense,
  toAction,
  toRule,
  toSense,
  toStatus,
  unusedSrdFixes,
} from './5etools-rules';
import { VERSION, fetchJson } from './5etools-source';

const BOOK_IDS: readonly BookId[] = ['PHB', 'DMG', 'MM', 'XPHB'];

async function fetchBook(id: BookId): Promise<[BookId, FiveToolsBook]> {
  const { bookData } = await fetchJson<{ bookData: FiveToolsBook[] }>(
    `book/book-${id.toLowerCase()}.json`,
  );
  if (bookData.length !== 1) throw new Error(`book-${id}: ${bookData.length} books in the file`);
  return [id, bookData[0]];
}

async function main() {
  const [{ variantrule }, { action }, { status }, { sense }, ...books] = await Promise.all([
    fetchJson<{ variantrule: FiveToolsRule[] }>('variantrules.json'),
    fetchJson<{ action: FiveToolsAction[] }>('actions.json'),
    fetchJson<{ status: FiveToolsStatus[] }>('conditionsdiseases.json'),
    fetchJson<{ sense: FiveToolsSense[] }>('senses.json'),
    ...BOOK_IDS.map(fetchBook),
  ]);
  const bookOf = Object.fromEntries(books) as Record<BookId, FiveToolsBook>;

  const counts: string[] = [];
  for (const book of ['srd-5.2', 'srd-5.1'] as const) {
    const srdRules = variantrule.filter((r) => isSrdRule(r, book));
    const srdActions = action.filter((a) => isSrdRule(a, book));
    const srdStatuses = status.filter((s) => isSrdRule(s, book));
    const srdSenses = sense.filter((s) => isSrdSense(s, book));
    const unused = unusedSrdFixes(book, [
      ...srdRules.map(({ name }) => ({ kind: 'rule' as const, name })),
      ...srdActions.map(({ name }) => ({ kind: 'action' as const, name })),
      ...srdStatuses.map(({ name }) => ({ kind: 'status' as const, name })),
      ...srdSenses.map(({ name }) => ({ kind: 'sense' as const, name })),
    ]);
    const sections = SRD_SECTIONS[book];
    unused.push(
      ...unusedSectionFixes(
        book,
        sections.map(({ name }) => name),
      ),
    );
    if (unused.length)
      throw new Error(`${book}: SRD fixes for entries 5etools no longer has: ${unused.join(', ')}`);

    const rules = [
      ...srdRules.map((r) => toRule(r, book)),
      ...sections.map((s) => toSectionRule(s, bookOf[s.book], book)),
    ];
    const nRules = await writeContentFiles(
      book,
      'rules.json',
      ruleDataSchema,
      ruleTextSchema,
      rules,
    );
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
    const nSenses = await writeContentFiles(
      book,
      'senses.json',
      senseDataSchema,
      ruleTextSchema,
      srdSenses.map((s) => toSense(s, book)),
    );
    counts.push(
      `SRD ${book.slice(4)} ${nRules} rules, ${nActions} actions, ${nStatuses} statuses, ${nSenses} senses`,
    );
  }
  console.log(`Rules: ${counts.join('; ')}, from 5etools ${VERSION}`);
}

await main();

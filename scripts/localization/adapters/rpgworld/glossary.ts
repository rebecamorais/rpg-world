/*
 * The RPGWorld pt-BR glossary for the validator. Data: `glossary.pt-BR.csv` (decision columns `target`,
 * `status`, `enforcement`, `scope`, plus evidence columns) and `glossary-decisions.pt-BR.json`, the
 * decisions the CSV was generated from (`docs/discovery/localization-infrastructure/scripts/glossary-evidence.mjs`).
 *
 * The CSV says which Portuguese form; it does not say how to find the English term. Rows that can bar a
 * segment (approved + required) get a hand-written matcher below, with the same context rules the
 * evidence script used. Every other row gets a matcher derived from its text and can only warn.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { GlossaryEnforcement, GlossaryEntry, GlossaryStatus } from '../../core/contracts';

const HERE = import.meta.dirname;
export const GLOSSARY_CSV = path.join(HERE, 'glossary.pt-BR.csv');
export const GLOSSARY_DECISIONS = path.join(HERE, 'glossary-decisions.pt-BR.json');

/** RFC 4180 CSV with a header row → one record per line. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field || row.length) rows.push([...row, field]);
  const [header, ...body] = rows;
  return body.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ''])));
}

export const foldAccents = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');

const ORDINAL =
  '(?:\\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)';
const DAMAGE_TYPES =
  'acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder';
// "cold damage", "fire, cold, or lightning damage", or the whole UI label ("Cold").
const damage = (word: string) =>
  new RegExp(
    `^${word}$|(?<![\\p{L}])${word}(?=(?:\\s*,?\\s*(?:or\\s+|and\\s+)?(?:${DAMAGE_TYPES}))*\\s+damage\\b)`,
    'iu',
  );
const word = (source: string, flags = 'iu') =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, flags);

/** Matchers for the rows that bar a segment, checked by hand against the evidence script. */
export const MATCHERS: Record<string, { source: RegExp; accepted: RegExp }> = {
  'saving throw': { source: word('saving throws?'), accepted: word('salvaguardas?') },
  'level (spell level / slot level)': {
    source: word(
      [
        `${ORDINAL}[- ]level(?=[- ](?:spell|slot|or higher))`,
        `(?:spell slot|slot)s? of ${ORDINAL} level`,
        "(?:spell|slot|spell's)\\s+levels?",
        'levels? (?:of the spell|or higher|above)',
        'higher levels?',
      ].join('|'),
    ),
    accepted: word('n[íi]ve(?:l|is)'),
  },
  'spell level in the UI (Circle / slots by level)': {
    source: /Circle \{|Level \{level\} (?:slot|Spells)|Slots per level|slots? by level|by level/i,
    accepted: word('n[íi]ve(?:l|is)'),
  },
  GM: { source: word('GM', 'u'), accepted: word('mestres?') },
  DM: { source: word('DM', 'u'), accepted: word('mestres?') },
  'roll (verb)': {
    // A roll after a determiner or "attack", "damage", "saving" is the noun ("jogada"); "rolling" alone
    // is movement ("rolling along the ground").
    source:
      /(?<!(?:a|an|any|the|your|each|that|this|new|its|their|attack|damage|saving)\s)(?<![\p{L}])roll(?:s|ed)?(?![\p{L}])|(?<![\p{L}])rolling(?=\s+(?:(?:a|an|the|dice)(?![\p{L}])|\d|d\d))/iu,
    accepted: word('rol(?:ar|e|es|a|as|ou|am|em|ando|agem|agens|ada|adas|ado|ados|ará|arão)'),
  },
  'bludgeoning (damage type)': { source: word('bludgeoning'), accepted: word('contundentes?') },
  'cold (damage type)': { source: damage('cold'), accepted: word('g[ée]lid[oa]s?') },
  'fire (damage type)': { source: damage('fire'), accepted: word('[íi]gne[oa]s?') },
  'force (damage type)': { source: damage('force'), accepted: word('energ[ée]tic[oa]s?') },
  'piercing (damage type)': { source: word('piercing'), accepted: word('perfurantes?') },
  'poison (damage type)': { source: damage('poison'), accepted: word('venenos[oa]s?') },
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ACCENTS: Record<string, string> = {
  a: '[aáàâã]',
  e: '[eéê]',
  i: '[ií]',
  o: '[oóôõ]',
  u: '[uúü]',
  c: '[cç]',
};
const tolerant = (text: string) =>
  [...foldAccents(text).toLowerCase()].map((ch) => ACCENTS[ch] ?? escape(ch)).join('');

/** One Portuguese word with its plural and gender forms; verbs with any ending. */
function inflect(w: string): string {
  const f = foldAccents(w).toLowerCase();
  const stem = (n: number) => tolerant(w.slice(0, w.length - n));
  if (/(?:ar|er|ir)$/.test(f) && f.length > 4) return `${stem(2)}\\p{L}*`;
  if (f.endsWith('ao'))
    return `${stem(2)}(?:${tolerant('ão')}|${tolerant('ões')}|${tolerant('ães')}|${tolerant('ãos')})`;
  if (/[oa]$/.test(f)) return `${stem(1)}[oaóá]s?`;
  if (f.endsWith('el')) return `${stem(2)}(?:el|eis)`;
  if (f.endsWith('il')) return `${stem(2)}(?:il|is)`;
  if (/[rz]$/.test(f)) return `${tolerant(w)}(?:es)?`;
  if (f.endsWith('m')) return `${stem(1)}(?:m|ns)`;
  if (f.endsWith('s')) return tolerant(w);
  return `${tolerant(w)}s?`;
}

/** Matchers from the row's text, for rows that only warn. */
function derived(en: string, target: string): { source: RegExp; accepted: RegExp } | null {
  const head = en.replace(/\s*\(.*\)\s*$/, '').trim();
  if (!head || head.includes('...')) return null;
  const alternatives = head.split(/\s*\/\s*/).filter(Boolean);
  const caseSensitive = alternatives.every((a) => /^[A-Z]{2,4}$/.test(a));
  const source = word(
    alternatives.map((a) => `${escape(a).replace(/\s+/g, '\\s+')}(?:s|es)?`).join('|'),
    caseSensitive ? 'u' : 'iu',
  );
  const forms = target
    .replace(/\s*\(.*\)\s*$/, '')
    .split('/')
    .map((form) => form.trim().split(/\s+/).map(inflect).join('\\s+'));
  return { source, accepted: word(forms.join('|')) };
}

interface Decisions {
  version: string;
  decisions: Record<string, { target: string; status: string; enforcement: string; scope: string }>;
}

/** The glossary as validator entries. Rows without a target and advisory rows are left out. */
export function loadGlossary(): GlossaryEntry[] {
  const rows = parseCsv(readFileSync(GLOSSARY_CSV, 'utf8'));
  return rows.flatMap((row): GlossaryEntry[] => {
    const enforcement = row.enforcement as GlossaryEnforcement;
    if (!row.target || enforcement === 'advisory') return [];
    const matcher = MATCHERS[row.en] ?? derived(row.en, row.target);
    if (!matcher) return [];
    return [
      {
        id: row.en,
        target: row.target,
        status: row.status as GlossaryStatus,
        enforcement,
        scope: row.scope ? row.scope.split('+') : [],
        ...matcher,
      },
    ];
  });
}

export const glossaryVersion = (): string =>
  (JSON.parse(readFileSync(GLOSSARY_DECISIONS, 'utf8')) as Decisions).version;

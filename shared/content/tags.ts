/*
 * 5etools tags: `{@tag body|source|display}`. They stay in the stored rules text; the screens turn
 * the ones they know (`condition`) into links and show the rest as plain text.
 */

export type TagNode =
  | { kind: 'text'; text: string }
  | { kind: 'tag'; tag: string; target: string; display: string | null; text: string };

/**
 * The words a stat block prints for its tags ({@h} → "Hit: ", {@actSave con} → "Constitution
 * Saving Throw:"), as the SRDs print them. The screens pass the ones of their language
 * (`messages/*.json`, `statBlock`); anything else gets these.
 */
export const STAT_BLOCK_LABELS = {
  hit: 'Hit:',
  miss: 'Miss:',
  hitOrMiss: 'Hit or Miss:',
  attackMw: 'Melee Weapon Attack:',
  attackRw: 'Ranged Weapon Attack:',
  attackMwRw: 'Melee or Ranged Weapon Attack:',
  attackMs: 'Melee Spell Attack:',
  attackRs: 'Ranged Spell Attack:',
  attackM: 'Melee Attack Roll:',
  attackR: 'Ranged Attack Roll:',
  attackMR: 'Melee or Ranged Attack Roll:',
  savingThrow: '{ability} Saving Throw:',
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
  failure: 'Failure:',
  firstFailure: 'First Failure:',
  secondFailure: 'Second Failure:',
  failureBy: 'Failure by {amount} or More:',
  success: 'Success:',
  failureOrSuccess: 'Failure or Success:',
  trigger: 'Trigger:',
  response: 'Response:',
  recharge: '(Recharge {from}–6)',
  rechargeSix: '(Recharge 6)',
} as const;

export type StatBlockLabel = keyof typeof STAT_BLOCK_LABELS;

/** A label with its values in place: `('failureBy', { amount: '5' })`. */
export type StatBlockLabels = (label: StatBlockLabel, values?: Record<string, string>) => string;

const englishLabels: StatBlockLabels = (label, values = {}) =>
  STAT_BLOCK_LABELS[label].replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '');

const ATTACKS: Readonly<Record<string, StatBlockLabel>> = {
  mw: 'attackMw',
  rw: 'attackRw',
  'mw,rw': 'attackMwRw',
  ms: 'attackMs',
  rs: 'attackRs',
  m: 'attackM',
  r: 'attackR',
  'm,r': 'attackMR',
};

const ABILITIES = new Set<string>(['str', 'dex', 'con', 'int', 'wis', 'cha']);

/** `{@atk mw}`, `{@actSave con}`…: the stat block's words, or `undefined` when the tag isn't one. */
function statBlockText(tag: string, parts: string[], label: StatBlockLabels): string | undefined {
  const [first = ''] = parts;
  switch (tag) {
    // "Hit: 13 (2d8 + 4)": the label and a space, like the printed block
    case 'h':
      return `${label('hit')} `;
    case 'm':
      return `${label('miss')} `;
    case 'hom':
      return `${label('hitOrMiss')} `;
    case 'hit':
      return /^-?\d+$/.test(first) ? (first.startsWith('-') ? first : `+${first}`) : undefined;
    case 'atk':
    case 'atkr':
      return ATTACKS[first] ? label(ATTACKS[first]) : undefined;
    case 'actSave':
      return ABILITIES.has(first)
        ? label('savingThrow', { ability: label(first as StatBlockLabel) })
        : undefined;
    case 'actSaveFail':
      return label(first === '1' ? 'firstFailure' : first === '2' ? 'secondFailure' : 'failure');
    case 'actSaveFailBy':
      return label('failureBy', { amount: first });
    case 'actSaveSuccess':
      return label('success');
    case 'actSaveSuccessOrFail':
      return label('failureOrSuccess');
    case 'actTrigger':
      return label('trigger');
    case 'actResponse':
      return label('response');
    case 'recharge':
      return !first || first === '6' ? label('rechargeSix') : label('recharge', { from: first });
    default:
      return undefined;
  }
}

const TAG = /\{@(\w+)\s*([^{}]*)\}/g;
const TAG_START = /\{@(\w+)/y;

/** What 5etools shows for a tag with this (already flat) body. */
function shown(tag: string, parts: string[], label: StatBlockLabels = englishLabels): string {
  const statBlock = statBlockText(tag, parts, label);
  if (statBlock !== undefined) return statBlock;
  if (tag === 'chance') return `${parts[0]}%`;
  // A roll's second part is what the text shows: {@damage 1d8 + summonSpellLevel|1d8 plus the
  // spell's level}, {@dice 1d34|Playing Card}
  if (tag === 'dice' || tag === 'damage') return parts[1] || parts[0];
  // A translation says it its own way: {@dc 15|CD 15}
  if (tag === 'dc') return parts[1] || `DC ${parts[0]}`;
  // The third part of these is a filter or a chapter, not display text
  if (tag === 'filter' || tag === 'book' || tag === 'adventure') return parts[0];
  // {@quickref Cover||3||total cover}: the third part is the chapter, the fifth the display text
  if (tag === 'quickref') return parts[4] || parts[0];
  if (tag === 'scaledamage' || tag === 'scaledice') return parts[2] ?? parts[0];
  return parts[2] || parts[0];
}

/**
 * `{@tag text|source|display}` → what 5etools shows: the display text, or else the text. `label`
 * gives a stat block's words in the screen's language (English when missing).
 */
export function stripTags(text: string, label?: StatBlockLabels): string {
  let previous: string;
  let current = text;
  // Tags can nest ({@b {@dice 1d6}}): strip the innermost first, until none is left
  do {
    previous = current;
    current = current.replace(TAG, (_, tag: string, body: string) =>
      shown(tag, body.split('|'), label),
    );
  } while (current !== previous);
  return current;
}

/** Only the outer tags become nodes; what is nested inside a body is plain text in its `text`. */
export function parseTags(text: string, label?: StatBlockLabels): TagNode[] {
  const nodes: TagNode[] = [];
  let plain = '';
  let i = 0;
  while (i < text.length) {
    TAG_START.lastIndex = i;
    const start = text[i] === '{' ? TAG_START.exec(text) : null;
    let end = -1;
    if (start) {
      let depth = 0;
      for (let j = i; j < text.length; j++) {
        if (text[j] === '{') depth++;
        else if (text[j] === '}' && --depth === 0) {
          end = j;
          break;
        }
      }
    }
    if (!start || end < 0) {
      plain += text[i++];
      continue;
    }
    if (plain) nodes.push({ kind: 'text', text: plain });
    plain = '';
    const tag = start[1];
    const body = stripTags(text.slice(i + start[0].length, end), label).trim();
    const parts = body.split('|');
    nodes.push({
      kind: 'tag',
      tag,
      target: parts[0].trim().toLowerCase(),
      display: parts[2] || null,
      text: shown(tag, parts, label),
    });
    i = end + 1;
  }
  if (plain) nodes.push({ kind: 'text', text: plain });
  return nodes;
}

/**
 * Every tag, nested ones included, innermost first (one pass per level, like `stripTags`).
 * `rest` is what follows the first part (source, filter, chapter…).
 */
export function tagsOf(text: string): { tag: string; target: string; rest: string }[] {
  const found: { tag: string; target: string; rest: string }[] = [];
  let previous: string;
  let current = text;
  do {
    previous = current;
    current = current.replace(TAG, (_, tag: string, body: string) => {
      const parts = body.split('|');
      found.push({
        tag,
        target: parts[0].trim().toLowerCase(),
        rest: parts.slice(1).join('|'),
      });
      return shown(tag, parts);
    });
  } while (current !== previous);
  return found;
}

/** Ids of the `condition` tags in these texts: no repeats, alphabetical. */
export function conditionIdsOf(...texts: (string | null | undefined)[]): string[] {
  const ids = new Set<string>();
  for (const text of texts) {
    for (const { tag, target } of tagsOf(text ?? '')) if (tag === 'condition') ids.add(target);
  }
  return [...ids].sort();
}

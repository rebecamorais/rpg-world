/*
 * 5etools tags `{@tag body|source|display}` for the translation pipeline: masking before the model,
 * restoring after it. The grammar itself (what each tag shows, which parts are identifiers) lives in
 * `shared/content/tags.ts`, shared with the app and the content tests.
 */
import { stripTags, tagKeysOf } from '@shared/content/tags';

import type { MarkupGrammar } from '../../core/contracts';
import { type MarkerSlot, type RepairResult, repairMarkers } from '../../core/markers';

// Dice, DCs, bonuses and chances: the model never sees them (stage A2 decision).
const OPAQUE = new Set([
  'damage',
  'scaledamage',
  'dice',
  'scaledice',
  'dc',
  'chance',
  'hit',
  'd20',
  'recharge',
]);
// The first part of these tags is the text they show.
const SHOWN_FIRST = new Set(['filter', 'book', 'adventure', 'i', 'b']);

export interface TagSlot extends MarkerSlot {
  whole: string;
  tag: string;
  parts: string[];
  /** Which part holds the display text when the tag is rebuilt. */
  displayIndex: number;
  /** What the tag shows in the source. */
  shown: string;
}

/** Top-level `{@…}` tags with their positions; braces are matched, so nested tags stay inside. */
function topLevelTags(text: string): { start: number; end: number }[] {
  const found: { start: number; end: number }[] = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith('{@', i)) {
      let depth = 0;
      for (let j = i; j < text.length; j++) {
        if (text[j] === '{') depth++;
        else if (text[j] === '}' && --depth === 0) {
          found.push({ start: i, end: j + 1 });
          i = j;
          break;
        }
      }
    }
    i++;
  }
  return found;
}

function slotOf(whole: string): TagSlot {
  const match = /^\{@(\w+)\s*([\s\S]*)\}$/.exec(whole);
  const tag = match?.[1] ?? '';
  const body = match?.[2] ?? '';
  const parts = body.split('|');
  const nested = body.includes('{');
  const displayIndex = SHOWN_FIRST.has(tag) ? 0 : tag === 'quickref' ? 4 : 2;
  const shown = parts[displayIndex] || parts[0];
  return { opaque: !match || nested || OPAQUE.has(tag), whole, tag, parts, displayIndex, shown };
}

/** `{@condition Charmed|XPHB}` → `<t0>Charmed</t0>`; `{@damage 2d6}` → `<t1/>`. */
export function maskTags(text: string): { masked: string; slots: TagSlot[] } {
  const slots: TagSlot[] = [];
  let masked = '';
  let last = 0;
  for (const { start, end } of topLevelTags(text)) {
    const slot = slotOf(text.slice(start, end));
    const id = slots.length;
    slots.push(slot);
    masked +=
      text.slice(last, start) + (slot.opaque ? `<t${id}/>` : `<t${id}>${slot.shown}</t${id}>`);
    last = end;
  }
  return { masked: masked + text.slice(last), slots };
}

function rebuild(slot: TagSlot, shown: string): string {
  if (slot.opaque || shown === slot.shown) return slot.whole;
  const parts = [...slot.parts];
  while (parts.length <= slot.displayIndex) parts.push('');
  parts[slot.displayIndex] = shown;
  return `{@${slot.tag} ${parts.join('|')}}`;
}

/** Puts the tags back. The text must already have passed `repairMarkers`. */
export function unmaskTags(text: string, slots: TagSlot[]): string {
  return text.replace(/<t(\d+)\/>|<t(\d+)>([\s\S]*?)<\/t\2>/g, (whole, self, id, shown) => {
    const slot = slots[Number(self ?? id)];
    if (!slot) return whole;
    return self !== undefined ? slot.whole : rebuild(slot, shown);
  });
}

/**
 * The model's answer back to stored text: deterministic marker repair, display text that cannot be
 * rebuilt into a tag, unmasking, and the project's tag parity against the English source.
 */
export function restoreTags(raw: string, slots: TagSlot[], source: string): RepairResult {
  const repaired = repairMarkers(raw, slots);
  if (!repaired.ok) return repaired;
  const fail = (reason: string): RepairResult => ({ ok: false, reason, repairs: repaired.repairs });
  for (const match of repaired.text.matchAll(/<t(\d+)>([\s\S]*?)<\/t\1>/g)) {
    if (/[|{}]/.test(match[2]))
      return fail(`display text of t${match[1]} has | or braces: ${match[2]}`);
    // An emptied wrapper falls back to the English identifier on screen: the term was lost.
    if (!match[2].trim()) return fail(`display text of t${match[1]} is empty`);
  }
  const text = unmaskTags(repaired.text, slots);
  if (tagKeysOf(text).join() !== tagKeysOf(source).join())
    return fail('tags differ from the source after rebuilding');
  return { ok: true, text, repairs: repaired.repairs };
}

/** The 5etools tags as the validator sees them. */
export const fiveToolsGrammar: MarkupGrammar = {
  keys: tagKeysOf,
  broken: (text) => {
    const left = stripTags(text).match(/\{@\w*|[{}]/g);
    return left ? [`markup left in the text: ${left.join(' ')}`] : [];
  },
  plain: stripTags,
  spans: /\{@[^{}]*\}/g,
};

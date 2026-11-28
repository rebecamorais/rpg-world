/*
 * Numbered markers stand in for protected markup while a model translates: `<tN>text</tN>` wraps
 * text the model translates, `<tN/>` is opaque (the model never sees what it replaces).
 *
 * The repair fixes form, never meaning. It only removes wrappers, never text, and it blocks whenever
 * it cannot know which wrapper is the right one. Rules: docs/discovery/localization-infrastructure/10-poc-plan.md (PoC 4).
 */

/** Slot N of a masked text: what marker `tN` must look like. */
export interface MarkerSlot {
  opaque: boolean;
}

export type RepairResult =
  { ok: true; text: string; repairs: string[] } | { ok: false; reason: string; repairs: string[] };

const MARKER = /<(\/?)t(\d+)(\/?)>/g;

interface Token {
  id: number;
  kind: 'open' | 'close' | 'self';
  start: number;
  end: number;
}

const tokensOf = (text: string): Token[] =>
  [...text.matchAll(MARKER)].map((m) => ({
    id: Number(m[2]),
    kind: m[1] ? 'close' : m[3] ? 'self' : 'open',
    start: m.index,
    end: m.index + m[0].length,
  }));

const sameText = (a: string, b: string) =>
  a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();

/** Every marker in place exactly once and well nested: the check the repair ends with. */
export function checkMarkers(text: string, slots: MarkerSlot[]): string | null {
  const tokens = tokensOf(text);
  const stack: Token[] = [];
  const pairs = new Map<number, number>();
  for (const token of tokens) {
    const slot = slots[token.id];
    if (!slot) return `marker t${token.id} is not in the source`;
    if (slot.opaque !== (token.kind === 'self'))
      return `marker t${token.id} has the wrong form (${slot.opaque ? 'opaque' : 'wrapper'} expected)`;
    if (token.kind === 'self') {
      pairs.set(token.id, (pairs.get(token.id) ?? 0) + 1);
    } else if (token.kind === 'open') {
      const outer = stack.at(-1);
      if (outer) return `markers nested or crossed: t${token.id} inside t${outer.id}`;
      stack.push(token);
    } else {
      const open = stack.pop();
      if (!open) return `marker t${token.id} closed without opening`;
      if (open.id !== token.id) return `markers crossed: t${open.id} closed by t${token.id}`;
      pairs.set(token.id, (pairs.get(token.id) ?? 0) + 1);
    }
  }
  const unclosed = stack.at(-1);
  if (unclosed) return `marker t${unclosed.id} not closed`;
  for (const [id, slot] of slots.entries()) {
    const count = pairs.get(id) ?? 0;
    if (count === 0) return `marker t${id} lost${slot.opaque ? ' (opaque)' : ''}`;
    if (count > 1) return `marker t${id} repeated ${count} times`;
  }
  return null;
}

/**
 * Deterministic repair of a model's answer, then the full check.
 * - Wrapper of a marker the source does not have: removed, its text kept.
 * - Same wrapper twice with the same text: the first is kept, the others unwrapped.
 * - Everything else (different texts, crossed, nested, lost, unclosed, any problem with an opaque
 *   marker): blocked.
 */
export function repairMarkers(raw: string, slots: MarkerSlot[]): RepairResult {
  const repairs: string[] = [];
  const fail = (reason: string): RepairResult => ({ ok: false, reason, repairs });

  // 1. Unknown ids. A wrapper only adds emphasis the source never had; an opaque one would be invented content.
  const unknown = new Set<number>();
  for (const token of tokensOf(raw)) {
    if (slots[token.id]) continue;
    if (token.kind === 'self') return fail(`opaque marker t${token.id} is not in the source`);
    unknown.add(token.id);
  }
  for (const id of unknown) repairs.push(`removed wrapper t${id}, not in the source`);
  let text = raw.replace(MARKER, (whole, _close: string, id: string) =>
    unknown.has(Number(id)) ? '' : whole,
  );

  // 2. Structure, before any repeat is touched: crossed and nested markers are never guessed.
  const tokens = tokensOf(text);
  const stack: Token[] = [];
  const pairs = new Map<number, { open: Token; close: Token }[]>();
  for (const token of tokens) {
    const slot = slots[token.id];
    if (slot.opaque !== (token.kind === 'self'))
      return fail(
        `marker t${token.id} has the wrong form (${slot.opaque ? 'opaque' : 'wrapper'} expected)`,
      );
    if (token.kind === 'self') continue;
    if (token.kind === 'open') {
      const outer = stack.at(-1);
      if (outer) return fail(`markers nested or crossed: t${token.id} inside t${outer.id}`);
      stack.push(token);
      continue;
    }
    const open = stack.pop();
    if (!open) return fail(`marker t${token.id} closed without opening`);
    if (open.id !== token.id) return fail(`markers crossed: t${open.id} closed by t${token.id}`);
    pairs.set(token.id, [...(pairs.get(token.id) ?? []), { open, close: token }]);
  }
  const unclosed = stack.at(-1);
  if (unclosed) return fail(`marker t${unclosed.id} not closed`);

  // 3. Repeated wrappers: only when every copy holds the same text is the first one certainly right.
  const drop: Token[] = [];
  for (const [id, list] of pairs) {
    if (list.length < 2) continue;
    const inner = list.map(({ open, close }) => text.slice(open.end, close.start));
    if (!inner.every((t) => sameText(t, inner[0])))
      return fail(`marker t${id} repeated with different texts: ${inner.join(' | ')}`);
    for (const { open, close } of list.slice(1)) drop.push(open, close);
    repairs.push(`unwrapped ${list.length - 1} repeat(s) of t${id}`);
  }
  for (const token of drop.sort((a, b) => b.start - a.start))
    text = text.slice(0, token.start) + text.slice(token.end);

  const problem = checkMarkers(text, slots);
  return problem ? fail(problem) : { ok: true, text, repairs };
}

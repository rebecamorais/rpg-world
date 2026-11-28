/*
 * ICU MessageFormat compared by tree, not by text: the same arguments with the same types, the same
 * select keys, plural keys valid for the target language, the same tags. Literal text may change.
 */
import { type MessageFormatElement, TYPE, parse } from '@formatjs/icu-messageformat-parser';

import type { Issue } from '../core/contracts';

type Node = MessageFormatElement;
type Options = Record<string, { value: Node[] }>;

const style = (node: { style?: unknown }) =>
  node.style == null
    ? ''
    : typeof node.style === 'string'
      ? node.style
      : JSON.stringify(node.style, (key, value) => (key === 'location' ? undefined : value));

/** What a node must keep in a translation; literals keep nothing. */
function head(node: Node): string | null {
  switch (node.type) {
    case TYPE.literal:
      return null;
    case TYPE.argument:
      return `{${node.value}}`;
    case TYPE.number:
    case TYPE.date:
    case TYPE.time:
      return `{${node.value}, ${TYPE[node.type]}${style(node) ? `, ${style(node)}` : ''}}`;
    case TYPE.pound:
      return '#';
    case TYPE.tag:
      return `<${node.value}>`;
    case TYPE.select:
      return `{${node.value}, select}`;
    case TYPE.plural:
      return `{${node.value}, ${node.pluralType === 'ordinal' ? 'selectordinal' : 'plural'}${node.offset ? `, offset:${node.offset}` : ''}}`;
  }
}

const group = (nodes: Node[], skipPound: boolean) => {
  const map = new Map<string, Node[]>();
  for (const node of nodes) {
    const key = head(node);
    if (key === null || (skipPound && key === '#')) continue;
    map.set(key, [...(map.get(key) ?? []), node]);
  }
  return map;
};

// Branches where the count may be said in words ("um item"): the # may go. Elsewhere it stays.
const LENIENT_POUND = (key: string) => key !== 'other';

/**
 * The target may add grammar the source language does not need: `{count} prepared` →
 * `{count, plural, one {# preparada} other {# preparadas}}`. Such a plural or select is compared as the
 * plain argument followed by what its "other" branch carries.
 */
function lift(
  source: Node[],
  target: Node[],
  where: string,
  locale: string,
  problems: string[],
): Node[] {
  const plain = new Set(source.filter((n) => n.type === TYPE.argument).map((n) => n.value));
  const branched = new Set(
    source.filter((n) => n.type === TYPE.plural || n.type === TYPE.select).map((n) => n.value),
  );
  const withoutPound = (nodes: Node[]) => nodes.filter((n) => n.type !== TYPE.pound);
  return target.flatMap((node): Node[] => {
    if (node.type !== TYPE.plural && node.type !== TYPE.select) return [node];
    if (!plain.has(node.value) || branched.has(node.value) || !node.options.other) return [node];
    const at = `${where}{${node.value}} `;
    // The keys still have to be valid, and every branch has to carry what "other" carries.
    if (node.type === TYPE.plural) {
      const categories = new Set<string>(
        new Intl.PluralRules(locale, { type: node.pluralType }).resolvedOptions().pluralCategories,
      );
      const invalid = Object.keys(node.options).filter(
        (k) => !k.startsWith('=') && !categories.has(k),
      );
      if (invalid.length) problems.push(`${at}keys: not valid in ${locale} [${invalid}]`);
    }
    const other = withoutPound(node.options.other.value);
    for (const [key, option] of Object.entries(node.options))
      if (key !== 'other')
        compare(other, withoutPound(option.value), `${at}${key} `, locale, problems);
    return [{ type: TYPE.argument, value: node.value }, ...other];
  });
}

function compare(
  source: Node[],
  target: Node[],
  where: string,
  locale: string,
  problems: string[],
  skipPound = false,
) {
  const a = group(source, skipPound);
  const b = group(lift(source, target, where, locale, problems), skipPound);
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const left = a.get(key) ?? [];
    const right = b.get(key) ?? [];
    if (left.length !== right.length) {
      problems.push(`${where}${key}: ${left.length} in the source, ${right.length} in the target`);
      continue;
    }
    left.forEach((node, i) => compareNode(node, right[i], `${where}${key} `, locale, problems));
  }
}

function compareNode(
  source: Node,
  target: Node,
  where: string,
  locale: string,
  problems: string[],
) {
  if (source.type === TYPE.tag && target.type === TYPE.tag)
    compare(source.children, target.children, where, locale, problems);
  if (source.type === TYPE.select && target.type === TYPE.select)
    compareOptions(source.options, target.options, where, locale, problems, false);
  if (source.type === TYPE.plural && target.type === TYPE.plural)
    compareOptions(
      source.options,
      target.options,
      where,
      locale,
      problems,
      true,
      source.pluralType,
    );
}

function compareOptions(
  source: Options,
  target: Options,
  where: string,
  locale: string,
  problems: string[],
  plural: boolean,
  pluralType?: Intl.PluralRulesOptions['type'],
) {
  const sourceKeys = Object.keys(source);
  const targetKeys = Object.keys(target);
  if (!plural) {
    const missing = sourceKeys.filter((k) => !target[k]);
    const extra = targetKeys.filter((k) => !source[k]);
    if (missing.length || extra.length)
      problems.push(`${where}keys: missing [${missing}] extra [${extra}]`);
  } else {
    const categories = new Set<string>(
      new Intl.PluralRules(locale, { type: pluralType }).resolvedOptions().pluralCategories,
    );
    const exact = (k: string) => k.startsWith('=');
    const missing = sourceKeys.filter((k) => (exact(k) || categories.has(k)) && !target[k]);
    const invalid = targetKeys.filter((k) => !exact(k) && !categories.has(k));
    const extraExact = targetKeys.filter((k) => exact(k) && !source[k]);
    if (!target.other) missing.push('other');
    if (missing.length || invalid.length || extraExact.length)
      problems.push(
        `${where}keys: missing [${[...new Set(missing)]}] not valid in ${locale} [${invalid}] extra [${extraExact}]`,
      );
  }
  for (const key of targetKeys) {
    // A category only the target language has is compared with the source's "other".
    const from = source[key] ?? (plural ? source.other : undefined);
    if (!from) continue;
    const lenient = plural && Boolean(source[key]) && LENIENT_POUND(key);
    compare(from.value, target[key].value, `${where}${key} `, locale, problems, lenient);
  }
}

const tryParse = (text: string): Node[] | null => {
  try {
    return parse(text);
  } catch {
    return null;
  }
};

export function checkIcu(source: string, target: string, targetLocale: string): Issue[] {
  const a = tryParse(source);
  if (!a) return []; // not ICU: the other checks apply
  const b = tryParse(target);
  if (!b)
    return [{ check: 'icu-syntax', severity: 'error', message: 'the target is not valid ICU' }];
  const problems: string[] = [];
  compare(a, b, '', targetLocale, problems);
  return problems.length
    ? [{ check: 'icu-structure', severity: 'error', message: problems.join('; ') }]
    : [];
}

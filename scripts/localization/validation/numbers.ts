/*
 * Numbers a translation must keep. Measures are recomputed from the source by the target locale's
 * unit policy, then every number of the target is compared with that: a measure converted wrong,
 * twice or not at all fails, and so does any other number that changed.
 */
import type { Issue, NumberWords, UnitPolicy } from '../core/contracts';

const blank = (text: string, ignore: RegExp[]) =>
  ignore.reduce((t, pattern) => t.replace(pattern, ' '), text);

/** Every number of the text, sorted; "1,5" and "1.5" are the same, "1.000" and "1,000" are 1000. */
export function numbersOf(text: string, ignore: RegExp[]): number[] {
  return (blank(text, ignore).match(/\d+(?:[.,]\d+)*/g) ?? [])
    .map((n) => Number(n.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(',', '.')))
    .sort((a, b) => a - b);
}

/** Items of `a` that `b` does not have, counting repeats. */
function minus(a: number[], b: number[]): number[] {
  const left = [...b];
  return a.filter((n) => {
    const i = left.indexOf(n);
    if (i < 0) return true;
    left.splice(i, 1);
    return false;
  });
}

/** Tokens that must be copied exactly (dice), compared as multisets. */
export function checkVerbatim(
  source: string,
  target: string,
  tokens: { name: string; pattern: RegExp }[],
): Issue[] {
  const of = (text: string, pattern: RegExp) =>
    (text.match(pattern) ?? []).map((t) => t.toLowerCase().replace(/\s+/g, '')).sort();
  return tokens.flatMap(({ name, pattern }) => {
    const a = of(source, pattern);
    const b = of(target, pattern);
    return a.join() === b.join()
      ? []
      : [{ check: name, severity: 'error' as const, message: `source [${a}] target [${b}]` }];
  });
}

export interface NumberOptions {
  /** Spans whose numbers are checked elsewhere (tags, dice). */
  ignore: RegExp[];
  units?: UnitPolicy;
  /** Numbers written as words ("fifth", "quinto"), per side. */
  numberWords?: NumberWords;
}

/** How many times each number is written as a word in the text. */
function wordCounts(text: string, words: Record<string, number>): Map<number, number> {
  const counts = new Map<number, number>();
  for (const token of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    const value = words[token];
    if (value !== undefined) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

/** Drops from `numbers` the ones the other side wrote as words, one word per number. */
function explained(numbers: number[], counts: Map<number, number>): number[] {
  return numbers.filter((n) => {
    const left = counts.get(n) ?? 0;
    if (!left) return true;
    counts.set(n, left - 1);
    return false;
  });
}

export function checkNumbers(source: string, target: string, options: NumberOptions): Issue[] {
  const issues: Issue[] = [];
  const converted = options.units?.convert(source);
  const manual = Boolean(converted?.manual.length);
  // What the policy cannot convert, a person converts: the numbers no longer prove anything.
  const severity = manual ? 'warning' : 'error';
  if (converted && manual)
    issues.push({
      check: 'units-manual',
      severity: 'warning',
      message: `measures the policy ${converted.policy} does not convert: ${converted.manual
        .map((f) => `"${f.text}" (${f.reason})`)
        .join(', ')}`,
    });

  const expected = numbersOf(converted?.text ?? source, options.ignore);
  const actual = numbersOf(target, options.ignore);
  const words = options.numberWords;
  // "above the fifth" → "acima do 5º"; "no 5th" → "no quinto": a word on one side, digits on the other.
  const missing = words
    ? explained(minus(expected, actual), wordCounts(target, words.target))
    : minus(expected, actual);
  const extra = words
    ? explained(minus(actual, expected), wordCounts(source, words.source))
    : minus(actual, expected);
  if (missing.length || extra.length) {
    // A converted value that is missing means the measure is wrong, doubled or not converted.
    const measured = new Set(converted?.values ?? []);
    const units = missing.some((n) => measured.has(n));
    issues.push({
      check: units ? 'units' : 'numbers',
      severity,
      message: `expected [${expected}] got [${actual}]: missing [${missing}] extra [${extra}]${
        units ? ` (policy ${converted?.policy})` : ''
      }`,
    });
  }

  const kept = options.units?.unconverted.exec(blank(target, options.ignore));
  if (kept)
    issues.push({
      check: 'units',
      severity,
      message: `source unit kept in the target: "${kept[0]}"`,
    });
  return issues;
}

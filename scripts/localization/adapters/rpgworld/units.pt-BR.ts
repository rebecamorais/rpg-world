/*
 * Unit conversion policy for Brazilian Portuguese, version 0.3.
 * Rules decided by the owner on 2026-11-27; spec in
 * docs/discovery/localization-infrastructure/proposals/unit-conversion.md.
 *
 * 0.3 (2026-11-28): conservative. An expression the policy does not support is left exactly as written
 * and reported; nothing is converted in part. Text inside {@tags} is never touched.
 *
 * The stage A benchmarks (poc2-bench.mjs, poc2b-bench.mjs) keep their own older table (mile x1.6,
 * pound x0.45) so their saved results stay reproducible; do not import this file there.
 */
import type { UnitFlag, UnitPolicy, UnitResult } from '../../core/contracts';

export const POLICY_VERSION = 'pt-BR/0.3';

type MetricUnit = 'meter' | 'kilometer' | 'kilogram' | 'centimeter' | 'liter' | 'milliliter';

interface UnitEntry {
  name: string;
  words: string;
  factor: number;
  unit: MetricUnit;
}

// English source unit → factor and metric unit (in English, for the model to translate).
const UNITS: UnitEntry[] = [
  { name: 'foot', words: 'foot|feet|ft\\.?', factor: 0.3, unit: 'meter' },
  { name: 'mile', words: 'miles?', factor: 1.5, unit: 'kilometer' },
  { name: 'pound', words: 'pounds?|lbs?\\.?', factor: 0.5, unit: 'kilogram' },
  { name: 'inch', words: 'inch(?:es)?', factor: 2.5, unit: 'centimeter' },
  { name: 'gallon', words: 'gallons?', factor: 4, unit: 'liter' },
  { name: 'pint', words: 'pints?', factor: 500, unit: 'milliliter' },
];
const NUMBER = '\\d+(?:,\\d{3})*(?:\\.\\d+)?';
const ANY_UNIT = `(?:${UNITS.map((u) => u.words).join('|')})`;
const OTHER_UNIT = '(?:ounces?|oz\\.?|yards?)';
const JOINER = '\\s+(?:to|or|and)\\s+|\\s*/\\s*|-by-|\\s*[-–]\\s*';
const round = (n: number) => Math.round(n * 10) / 10;
const parse = (digits: string) => Number(digits.replace(/,/g, ''));
const entryFor = (word: string): UnitEntry => {
  const entry = UNITS.find((u) => new RegExp(`^(?:${u.words})$`, 'i').test(word));
  if (!entry) throw new Error(`unit policy: no entry for "${word}"`);
  return entry;
};

interface Metric {
  value: number;
  unit: MetricUnit;
}

function metric(value: number, entry: UnitEntry): Metric {
  // 1 foot is written "30 centimeters" in the approved content (16 of 16).
  if (entry.name === 'foot' && value === 1) return { value: 30, unit: 'centimeter' };
  return { value: round(value * entry.factor), unit: entry.unit };
}
const english = ({ value, unit }: Metric, hyphen: boolean) =>
  hyphen ? `${value}-${unit}` : `${value} ${unit}${value === 1 ? '' : 's'}`;

// Expressions the code must not convert: the whole span is kept as written and reported.
const UNSUPPORTED: [RegExp, string][] = (
  [
    [
      `(?:${NUMBER}[- ])?(?:square|cubic)[- ](?:${ANY_UNIT}|${OTHER_UNIT})(?![\\w])`,
      'area or volume',
    ],
    [`(?:${NUMBER}(?:${JOINER}))?${NUMBER}[- ]miles? per hour|${NUMBER}[- ]?mph(?![\\w])`, 'speed'],
    [`${NUMBER}[- ]${OTHER_UNIT}(?![\\w])`, 'unit without a rule'],
    [`(?<![\\w])[-−]${NUMBER}[- ]${ANY_UNIT}(?![\\w])`, 'negative value'],
    [
      `${NUMBER}[- ]${ANY_UNIT},?\\s+(?:and\\s+)?${NUMBER}[- ]${ANY_UNIT}(?![\\w])`,
      'compound measurement',
    ],
    [
      `(?<![\\w])(?:a|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|fifty|hundred|half)[- ]${ANY_UNIT}(?![\\w])`,
      'number written as a word',
    ],
    [`(?<![\\w])(?:per|each|every|number of|in) ${ANY_UNIT}(?![\\w])`, 'unit without a number'],
  ] as const
).map(([pattern, reason]) => [new RegExp(pattern, 'gi'), reason]);

// One pass over the text: a single number or a group of two numbers, then the unit.
const MEASURE = new RegExp(
  `(?<![\\w.,/–−-])(${NUMBER})(?:(${JOINER})(${NUMBER}))?([- ])(${ANY_UNIT})(?![\\w])`,
  'gi',
);

function convertPlain(plain: string, result: Omit<UnitResult, 'text' | 'policy'>): string {
  const kept: [number, number][] = []; // spans that must stay as written
  for (const [pattern, reason] of UNSUPPORTED)
    for (const match of plain.matchAll(pattern)) {
      kept.push([match.index, match.index + match[0].length]);
      result.manual.push({ text: match[0], reason });
    }
  return plain.replace(
    MEASURE,
    (
      whole: string,
      a: string,
      joiner: string | undefined,
      b: string | undefined,
      gap: string,
      word: string,
      offset: number,
    ) => {
      const end = offset + whole.length;
      if (kept.some(([from, to]) => offset < to && end > from)) return whole;
      const entry = entryFor(word);
      const flag = (reason: string) => {
        result.manual.push({ text: whole, reason });
        return whole;
      };
      if (joiner === undefined || b === undefined) {
        const converted = metric(parse(a), entry);
        result.conversions.push({ from: whole, unit: entry.name });
        result.values.push(converted.value);
        return english(converted, gap === '-');
      }
      const [low, high] = [parse(a), parse(b)];
      // "1/2 inch" is a fraction, "20/60 feet" is a pair of ranges.
      if (joiner.trim() === '/' && low < high && high <= 16) return flag('fraction');
      const [first, second] = [metric(low, entry), metric(high, entry)];
      if (first.unit !== second.unit) return flag('range crossing units');
      result.conversions.push({ from: whole, unit: entry.name });
      result.values.push(first.value, second.value);
      return `${first.value}${joiner}${english(second, gap === '-')}`;
    },
  );
}

/**
 * Converts measurements in English source text. Returns the new text, what changed and what needs a
 * person. Tags ({@item Rope (50 feet)|XPHB}) carry identifiers: they are never changed, only reported.
 */
export function convertUnits(source: string): UnitResult {
  const result = { conversions: [], manual: [] as UnitFlag[], values: [] as number[] };
  const inTag = new RegExp(`${NUMBER}[- ]${ANY_UNIT}(?![\\w])`, 'i');
  const text = source
    .split(/(\{@[^}]*\})/)
    .map((part) => {
      if (!part.startsWith('{@')) return convertPlain(part, result);
      if (inTag.test(part)) result.manual.push({ text: part, reason: 'measurement inside a tag' });
      return part;
    })
    .join('');
  // A ratio or formula ("2 feet per foot", "a number of feet equal to...") changes what the other numbers
  // in the same text mean, so nothing in that text is converted: a person does the whole text.
  if (result.manual.some((flag) => flag.reason === 'unit without a number'))
    return {
      text: source,
      conversions: [],
      manual: result.manual,
      values: [],
      policy: POLICY_VERSION,
    };
  return { text, ...result, policy: POLICY_VERSION };
}

// How a converted measurement is written in Portuguese.
const PT: Record<MetricUnit, [string, string]> = {
  meter: ['metro', 'metros'],
  kilometer: ['quilômetro', 'quilômetros'],
  kilogram: ['quilo', 'quilos'],
  centimeter: ['centímetro', 'centímetros'],
  liter: ['litro', 'litros'],
  milliliter: ['mililitro', 'mililitros'],
};

/** "1,5 metro", "2 metros", "1,5 quilômetro": decimal comma, unit spelled out, singular below 2. */
export const formatPt = (value: number, unit: string): string =>
  `${String(value).replace('.', ',')} ${PT[unit as MetricUnit][value < 2 ? 0 : 1]}`;

/** The policy as the validator uses it. */
export const unitPolicyPtBR: UnitPolicy = {
  version: POLICY_VERSION,
  convert: convertUnits,
  // A number followed by an imperial unit in Portuguese: "30 pés", "10 milhas", "5 libras".
  unconverted:
    /\d(?:[\d.,]*\d)?\s*(?:-\s*)?(?:pés|pé|polegadas?|milhas?|libras?|galões|galão|pints?|feet|foot|miles?|pounds?|inch(?:es)?|gallons?)(?![\p{L}])/iu,
};

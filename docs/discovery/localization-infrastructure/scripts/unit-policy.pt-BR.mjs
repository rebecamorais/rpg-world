// Unit conversion policy for Brazilian Portuguese, version 0.3.
// Rules decided by the owner on 2026-11-27; spec in ../proposals/unit-conversion.md.
// This is the policy the next evaluation (stage B) must use.
// The stage A benchmarks (poc2-bench.mjs, poc2b-bench.mjs) keep their own older table (mile x1.6,
// pound x0.45) so their saved results stay reproducible; do not import this file there.
//
// 0.3 (2026-11-28): conservative. An expression the policy does not support is left exactly as written
// and reported; nothing is converted in part. Text inside {@tags} is never touched.
//
//   node docs/discovery/localization-infrastructure/scripts/unit-policy.pt-BR.mjs --test
export const POLICY_VERSION = 'pt-BR/0.3';

// English source unit → factor and metric unit (in English, for the model to translate).
const UNITS = [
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
const round = (n) => Math.round(n * 10) / 10;
const parse = (digits) => Number(digits.replace(/,/g, ''));
const entryFor = (word) => UNITS.find((u) => new RegExp(`^(?:${u.words})$`, 'i').test(word));

function metric(value, entry) {
  // 1 foot is written "30 centimeters" in the approved content (16 of 16).
  if (entry.name === 'foot' && value === 1) return { value: 30, unit: 'centimeter' };
  return { value: round(value * entry.factor), unit: entry.unit };
}
const english = ({ value, unit }, hyphen) =>
  hyphen ? `${value}-${unit}` : `${value} ${unit}${value === 1 ? '' : 's'}`;

// Expressions the code must not convert: the whole span is kept as written and reported.
const UNSUPPORTED = [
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
].map(([pattern, reason]) => [new RegExp(pattern, 'gi'), reason]);

// One pass over the text: a single number or a group of two numbers, then the unit.
const MEASURE = new RegExp(
  `(?<![\\w.,/–−-])(${NUMBER})(?:(${JOINER})(${NUMBER}))?([- ])(${ANY_UNIT})(?![\\w])`,
  'gi',
);

function convertPlain(plain, conversions, manual) {
  const kept = []; // [start, end] spans that must stay as written
  for (const [pattern, reason] of UNSUPPORTED)
    for (const match of plain.matchAll(pattern)) {
      kept.push([match.index, match.index + match[0].length]);
      manual.push({ text: match[0], reason });
    }
  return plain.replace(MEASURE, (whole, a, joiner, b, gap, word, offset) => {
    const end = offset + whole.length;
    if (kept.some(([from, to]) => offset < to && end > from)) return whole;
    const entry = entryFor(word);
    const flag = (reason) => {
      manual.push({ text: whole, reason });
      return whole;
    };
    if (joiner === undefined) {
      conversions.push({ from: whole, unit: entry.name });
      return english(metric(parse(a), entry), gap === '-');
    }
    const [low, high] = [parse(a), parse(b)];
    // "1/2 inch" is a fraction, "20/60 feet" is a pair of ranges.
    if (joiner.trim() === '/' && low < high && high <= 16) return flag('fraction');
    const [first, second] = [metric(low, entry), metric(high, entry)];
    if (first.unit !== second.unit) return flag('range crossing units');
    conversions.push({ from: whole, unit: entry.name });
    return `${first.value}${joiner}${english(second, gap === '-')}`;
  });
}

/**
 * Converts measurements in English source text. Returns the new text, what changed and what needs a
 * person. Tags ({@item Rope (50 feet)|XPHB}) carry identifiers: they are never changed, only reported.
 */
export function convertUnits(source) {
  const conversions = [];
  const manual = [];
  const inTag = new RegExp(`${NUMBER}[- ]${ANY_UNIT}(?![\\w])`, 'i');
  const text = source
    .split(/(\{@[^}]*\})/)
    .map((part) => {
      if (!part.startsWith('{@')) return convertPlain(part, conversions, manual);
      if (inTag.test(part)) manual.push({ text: part, reason: 'measurement inside a tag' });
      return part;
    })
    .join('');
  // A ratio or formula ("2 feet per foot", "a number of feet equal to...") changes what the other numbers
  // in the same text mean, so nothing in that text is converted: a person does the whole text.
  if (manual.some((flag) => flag.reason === 'unit without a number'))
    return { text: source, conversions: [], manual, policy: POLICY_VERSION };
  return { text, conversions, manual, policy: POLICY_VERSION };
}

// How a converted measurement is written in Portuguese (used by the validator to recompute the target).
const PT = {
  meter: ['metro', 'metros'],
  kilometer: ['quilômetro', 'quilômetros'],
  kilogram: ['quilo', 'quilos'],
  centimeter: ['centímetro', 'centímetros'],
  liter: ['litro', 'litros'],
  milliliter: ['mililitro', 'mililitros'],
};
/** "1,5 metro", "2 metros", "1,5 quilômetro": decimal comma, unit spelled out, singular below 2. */
export const formatPt = (value, unit) =>
  `${String(value).replace('.', ',')} ${PT[unit][value < 2 ? 0 : 1]}`;

if (process.argv.includes('--test')) {
  const cases = [
    // [source, expected text, expected number of manual flags]
    ['within 30 feet of you', 'within 9 meters of you', 0],
    ['a 5-foot step', 'a 1.5-meter step', 0],
    ['a 20-foot-radius sphere', 'a 6-meter-radius sphere', 0],
    ['a 10-foot cube', 'a 3-meter cube', 0],
    ['1 foot thick', '30 centimeters thick', 0],
    ['within 1 mile', 'within 1.5 kilometers', 0],
    ['up to 10 miles away', 'up to 15 kilometers away', 0],
    ['weighs 10 pounds', 'weighs 5 kilograms', 0],
    ['carry 500 lb. of gear', 'carry 250 kilograms of gear', 0],
    ['6 inches deep', '6 inches deep'.replace('6 inches', '15 centimeters'), 0],
    ['holds 2 gallons', 'holds 8 liters', 0],
    ['1 pint of oil', '500 milliliters of oil', 0],
    ['5 to 20 feet tall', '1.5 to 6 meters tall', 0],
    ['range 20/60 feet', 'range 6/18 meters', 0],
    ['1,000 feet', '300 meters', 0],
    ['2.5 feet', '0.8 meters', 0],
    // never touched: levels, dice, DCs, durations
    ['a 5th-level spell slot, 2d6 damage, DC 15, 10 minutes', null, 0],
    ['land on its feet', null, 0],
    ['the ice pounds the area', null, 0],
    // idempotent: metric text is not converted again
    ['within 9 meters of you', null, 0],
    // reported, never converted in part
    ['a number of feet equal to 5 times your level', null, 1],
    ['2 feet per foot of height', null, 1],
    ['within 30 feet; it moves a number of feet equal to your level', null, 1],
    ['10 square feet of wall', null, 1],
    ['ten feet away', null, 1],
    ['1 cubic foot of stone', null, 1],
    ['4 ounces of acid', null, 1],
    ['1 to 5 feet', null, 1], // would be "30 centimeters to 1.5 meters": two units, a person decides
    ['1/2 pound', null, 1],
    ['bars spaced 1/2 inch apart', null, 1],
    ['10 miles per hour', null, 1],
    ['from 20 to 50 miles per hour', null, 1],
    ['-5 feet', null, 1],
    ['5 feet 6 inches tall', null, 1],
    ['{@item Hempen Rope (50 feet)|phb|50 feet of hempen rope}', null, 1],
    [
      'a {@filter 10-foot pole|items} and 10 feet of chain',
      'a {@filter 10-foot pole|items} and 3 meters of chain',
      1,
    ],
    // supported ranges and pairs
    ['5-10 feet', '1.5-3 meters', 0],
    ['5–10 feet', '1.5–3 meters', 0],
    ['5 feet to 1 mile', '1.5 meters to 1.5 kilometers', 0],
    ['1 foot to 5 feet', '30 centimeters to 1.5 meters', 0],
    ['a 30-foot-long, 5-foot-wide line', 'a 9-meter-long, 1.5-meter-wide line', 0],
    ['10 feet by 10 feet', '3 meters by 3 meters', 0],
  ];
  let failed = 0;
  for (const [source, expected, flags] of cases) {
    const result = convertUnits(source);
    const want = expected ?? source;
    if (result.text !== want || result.manual.length !== flags) {
      failed++;
      console.log(
        `FAIL ${source}\n  got  ${result.text} (${result.manual.length} flags)\n  want ${want} (${flags} flags)`,
      );
    }
  }
  const forms = [
    [1.5, 'meter', '1,5 metro'],
    [1, 'meter', '1 metro'],
    [2, 'meter', '2 metros'],
    [9, 'meter', '9 metros'],
    [1.5, 'kilometer', '1,5 quilômetro'],
    [15, 'kilometer', '15 quilômetros'],
    [30, 'centimeter', '30 centímetros'],
    [0.5, 'kilogram', '0,5 quilo'],
  ];
  for (const [value, unit, want] of forms)
    if (formatPt(value, unit) !== want) {
      failed++;
      console.log(`FAIL formatPt(${value}, ${unit}) = ${formatPt(value, unit)}, want ${want}`);
    }
  console.log(failed ? `${failed} failed` : `${cases.length + forms.length} cases passed`);
  process.exit(failed ? 1 : 0);
}

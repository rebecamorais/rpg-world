// Unit conversion policy for Brazilian Portuguese, version 0.2 (owner decisions of 2026-11-27).
// Spec: ../proposals/unit-conversion.md. This is the policy the next evaluation (stage B) must use.
// The stage A benchmarks (poc2-bench.mjs, poc2b-bench.mjs) keep their own older table (mile x1.6,
// pound x0.45) so their saved results stay reproducible; do not import this file there.
//
//   node docs/discovery/localization-infrastructure/scripts/unit-policy.pt-BR.mjs --test
export const POLICY_VERSION = 'pt-BR/0.2';

// English source unit → [factor, metric unit in English, for the model to translate].
const UNITS = [
  { name: 'foot', words: 'foot|feet|ft\\.?', factor: 0.3, unit: 'meter' },
  { name: 'mile', words: 'miles?', factor: 1.5, unit: 'kilometer' },
  { name: 'pound', words: 'pounds?|lbs?\\.?', factor: 0.5, unit: 'kilogram' },
  { name: 'inch', words: 'inch(?:es)?', factor: 2.5, unit: 'centimeter' },
  { name: 'gallon', words: 'gallons?', factor: 4, unit: 'liter' },
  { name: 'pint', words: 'pints?', factor: 500, unit: 'milliliter' },
];
const NUMBER = '\\d+(?:,\\d{3})*(?:\\.\\d+)?';
const round = (n) => Math.round(n * 10) / 10;
const parse = (digits) => Number(digits.replace(/,/g, ''));

function metric(value, entry) {
  // 1 foot is written "30 centimeters" in the approved content (16 of 16).
  if (entry.name === 'foot' && value === 1) return { value: 30, unit: 'centimeter' };
  return { value: round(value * entry.factor), unit: entry.unit };
}
const english = ({ value, unit }, hyphen) =>
  hyphen ? `${value}-${unit}` : `${value} ${unit}${value === 1 ? '' : 's'}`;

// Measurements the code must not convert on its own: reported for manual review.
const MANUAL = [
  [/\b(?:square|cubic) (?:foot|feet|inch(?:es)?|miles?|yards?)\b/gi, 'area or volume'],
  [/\b\d+(?:\.\d+)?[- ](?:ounces?|oz\.?|yards?)\b/gi, 'unit without a rule'],
  [/\bmiles? per hour\b|\bmph\b/gi, 'speed'],
  [
    /\b(?:a|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|fifty|hundred|half)[- ](?:foot|feet|miles?|pounds?|inch(?:es)?|gallons?)\b/gi,
    'number written as a word',
  ],
  [
    /\b(?:per|each|every|number of|in) (?:foot|feet|miles?|pounds?|inch(?:es)?)\b/gi,
    'unit without a number',
  ],
];

/** Converts measurements in English source text. Returns the new text, what changed and what needs a person. */
export function convertUnits(source) {
  const conversions = [];
  const manual = [];
  for (const [pattern, reason] of MANUAL)
    for (const match of source.matchAll(pattern)) manual.push({ text: match[0], reason });

  let text = source;
  for (const entry of UNITS) {
    const unit = `(?:${entry.words})(?![\\w.])`;
    // "5 to 20 feet", "20/60 feet": every number in the group takes the unit.
    text = text.replace(
      new RegExp(`(${NUMBER})(\\s*(?:to|or|and|/|-by-)\\s*)(${NUMBER})([- ])${unit}`, 'gi'),
      (whole, a, joiner, b, gap) => {
        const first = metric(parse(a), entry);
        const second = metric(parse(b), entry);
        if (first.unit !== second.unit) {
          manual.push({ text: whole, reason: 'range crossing units' });
          return whole;
        }
        conversions.push({ from: whole, unit: entry.name });
        return `${first.value}${joiner}${english(second, gap === '-')}`;
      },
    );
    text = text.replace(new RegExp(`(${NUMBER})([- ])${unit}`, 'gi'), (whole, digits, gap) => {
      conversions.push({ from: whole, unit: entry.name });
      return english(metric(parse(digits), entry), gap === '-');
    });
  }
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
    // reported, not converted
    ['a number of feet equal to 5 times your level', null, 1],
    ['2 feet per foot of height', '0.6 meters per foot of height', 1],
    ['10 square feet of wall', null, 1],
    ['ten feet away', null, 1],
    ['1 cubic foot of stone', null, 1],
    ['4 ounces of acid', null, 1],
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

import { describe, expect, it } from 'vitest';

import { POLICY_VERSION, convertUnits, formatPt } from './units.pt-BR';

// Ported from the `--test` cases of the discovery script (pt-BR/0.3, 42 conversions + 8 written forms).
// [source, expected text (null = unchanged), expected number of manual flags]
const CASES: [string, string | null, number][] = [
  ['within 30 feet of you', 'within 9 meters of you', 0],
  ['a 5-foot step', 'a 1.5-meter step', 0],
  ['a 20-foot-radius sphere', 'a 6-meter-radius sphere', 0],
  ['a 10-foot cube', 'a 3-meter cube', 0],
  ['1 foot thick', '30 centimeters thick', 0],
  ['within 1 mile', 'within 1.5 kilometers', 0],
  ['up to 10 miles away', 'up to 15 kilometers away', 0],
  ['weighs 10 pounds', 'weighs 5 kilograms', 0],
  ['carry 500 lb. of gear', 'carry 250 kilograms of gear', 0],
  ['6 inches deep', '15 centimeters deep', 0],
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

const FORMS: [number, string, string][] = [
  [1.5, 'meter', '1,5 metro'],
  [1, 'meter', '1 metro'],
  [2, 'meter', '2 metros'],
  [9, 'meter', '9 metros'],
  [1.5, 'kilometer', '1,5 quilômetro'],
  [15, 'kilometer', '15 quilômetros'],
  [30, 'centimeter', '30 centímetros'],
  [0.5, 'kilogram', '0,5 quilo'],
];

describe('unit policy pt-BR/0.3', () => {
  it('has the version the docs cite', () => {
    expect(POLICY_VERSION).toBe('pt-BR/0.3');
    expect(CASES.length + FORMS.length).toBe(50);
  });

  it.each(CASES)('%s', (source, expected, flags) => {
    const result = convertUnits(source);
    expect(result.text).toBe(expected ?? source);
    expect(result.manual).toHaveLength(flags);
    expect(result.policy).toBe(POLICY_VERSION);
  });

  it.each(FORMS)('formatPt(%s, %s) = %s', (value, unit, want) => {
    expect(formatPt(value, unit)).toBe(want);
  });

  it('reports the metric values it produced', () => {
    expect(convertUnits('within 30 feet; up to 1 mile away').values).toEqual([9, 1.5]);
    expect(convertUnits('5 to 20 feet').values).toEqual([1.5, 6]);
    expect(convertUnits('no measure here').values).toEqual([]);
  });

  it('a ratio keeps the whole text as written, values included', () => {
    const result = convertUnits('within 30 feet; it moves a number of feet equal to your level');
    expect(result.conversions).toEqual([]);
    expect(result.values).toEqual([]);
  });
});

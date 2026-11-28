import { describe, expect, it } from 'vitest';

import { type MarkerSlot, repairMarkers } from './markers';

// t0 and t1 wrap translatable text; t2 is opaque (dice, DC...).
const SLOTS: MarkerSlot[] = [{ opaque: false }, { opaque: false }, { opaque: true }];
const repaired = (raw: string, slots = SLOTS) => {
  const result = repairMarkers(raw, slots);
  if (!result.ok) throw new Error(`blocked: ${result.reason}`);
  return result;
};
const blocked = (raw: string, slots = SLOTS) => {
  const result = repairMarkers(raw, slots);
  expect(result.ok).toBe(false);
  return result.ok ? '' : result.reason;
};

describe('repairMarkers (PoC 4 table)', () => {
  it('passes a well-formed answer unchanged', () => {
    const raw = 'Você fica <t0>caído</t0> e <t1>cego</t1>, sofre <t2/>.';
    expect(repaired(raw)).toEqual({ ok: true, text: raw, repairs: [] });
  });

  it('a marker the source does not have, wrapping text: drops the wrapper, keeps the text', () => {
    const result = repaired('<t0>caído</t0>, <t1>cego</t1>, <t2/> e <t7>bater</t7>.');
    expect(result.text).toBe('<t0>caído</t0>, <t1>cego</t1>, <t2/> e bater.');
    expect(result.repairs).toHaveLength(1);
  });

  it('the same marker twice with the same text: keeps the first', () => {
    const result = repaired('<t0>contido</t0>, <t1>cego</t1> <t2/>; fica <t0>Contido</t0>.');
    expect(result.text).toBe('<t0>contido</t0>, <t1>cego</t1> <t2/>; fica Contido.');
    expect(result.repairs).toHaveLength(1);
  });

  it('the same marker twice with different texts: blocks', () => {
    expect(blocked('<t0>contido</t0>, <t1>cego</t1> <t2/>; <t0>preso</t0>.')).toMatch(/t0/);
  });

  it('crossed markers: blocks', () => {
    expect(blocked('<t0>a <t1>b</t0> c</t1> <t2/>')).toMatch(/cross|nest/);
  });

  it('nested markers: blocks', () => {
    expect(blocked('<t0>a <t1>b</t1> c</t0> <t2/>')).toMatch(/nest/);
  });

  it('a lost translatable marker: blocks (major-image)', () => {
    expect(blocked('deixar uma criatura surda, <t1>cega</t1> <t2/>')).toMatch(/t0/);
  });

  it('an opaque marker lost, repeated or unknown: blocks, never repairs', () => {
    expect(blocked('<t0>a</t0> <t1>b</t1>')).toMatch(/t2/);
    expect(blocked('<t0>a</t0> <t1>b</t1> <t2/> <t2/>')).toMatch(/t2/);
    expect(blocked('<t0>a</t0> <t1>b</t1> <t2/> <t9/>')).toMatch(/t9/);
  });

  it('a marker left open or closed without opening: blocks', () => {
    expect(blocked('<t0>a <t1>b</t1> <t2/>')).toMatch(/t0/);
    expect(blocked('a</t0> <t1>b</t1> <t2/>')).toMatch(/t0/);
  });

  it('the wrong kind of marker for the slot: blocks', () => {
    expect(blocked('<t0/> <t1>b</t1> <t2/>')).toMatch(/t0/);
    expect(blocked('<t0>a</t0> <t1>b</t1> <t2>x</t2>')).toMatch(/t2/);
  });

  it('repairs only wrappers: the text outside markers never changes', () => {
    const raw = 'Antes <t9>x</t9> <t0>a</t0> meio <t1>b</t1> <t2/> fim <t0>a</t0>.';
    const strip = (text: string) => text.replace(/<\/?t\d+\/?>/g, '');
    expect(strip(repaired(raw).text)).toBe(strip(raw));
  });
});

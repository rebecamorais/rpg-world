import { describe, expect, it } from 'vitest';

import { type FiveToolsLanguage, isSrdLanguage, toLanguage } from './5etools-languages';

const language = (fields: Partial<FiveToolsLanguage>): FiveToolsLanguage => ({
  name: 'Dwarvish',
  source: 'PHB',
  srd: true,
  type: 'standard',
  ...fields,
});

describe('toLanguage', () => {
  it('id pelo nome, tipo e escrita (5.1)', () => {
    const { data, text } = toLanguage(
      language({ name: 'Giant', script: 'Dwarvish', typicalSpeakers: ['ogres'] }),
      'srd-5.1',
    );
    expect(data).toEqual({ id: 'giant', type: 'standard', script: 'dwarvish' });
    expect(text).toEqual({ name: 'Giant' });
  });

  it("Thieves' Cant vira thieves-cant, sem escrita, e Deep Speech fica sem escrita", () => {
    expect(toLanguage(language({ name: "Thieves' Cant", type: 'secret' }), 'srd-5.1').data).toEqual(
      { id: 'thieves-cant', type: 'secret' },
    );
    expect(
      toLanguage(language({ name: 'Deep Speech', type: 'exotic', script: 'none' }), 'srd-5.1').data,
    ).toEqual({ id: 'deep-speech', type: 'exotic' });
  });

  it('dialetos com id e nome', () => {
    const { data, text } = toLanguage(
      language({
        name: 'Primordial',
        type: 'rare',
        source: 'XPHB',
        srd: undefined,
        srd52: true,
        dialects: ['Auran', 'Aquan', 'Ignan', 'Terran'],
      }),
      'srd-5.2',
    );
    expect(data).toEqual({
      id: 'primordial',
      type: 'rare',
      dialects: ['auran', 'aquan', 'ignan', 'terran'],
    });
    expect(text.dialects).toEqual({
      auran: 'Auran',
      aquan: 'Aquan',
      ignan: 'Ignan',
      terran: 'Terran',
    });
  });

  it('no 5.2 a escrita e a origem ficam de fora (não estão no SRD 5.2.1)', () => {
    const { data } = toLanguage(
      language({
        name: 'Draconic',
        source: 'XPHB',
        srd: undefined,
        srd52: true,
        script: 'Draconic',
        origin: 'Dragons',
      }),
      'srd-5.2',
    );
    expect(data).toEqual({ id: 'draconic', type: 'standard' });
  });

  it('para em campo ou tipo que não conhece', () => {
    expect(() => toLanguage(language({ foo: 1 } as Partial<FiveToolsLanguage>), 'srd-5.1')).toThrow(
      /fields the importer doesn't know: foo/,
    );
    expect(() => toLanguage(language({ type: 'rare' }), 'srd-5.1')).toThrow(/type "rare"/);
    expect(() =>
      toLanguage(language({ source: 'XPHB', srd52: true, type: 'exotic' }), 'srd-5.2'),
    ).toThrow(/type "exotic"/);
  });
});

describe('isSrdLanguage', () => {
  it('filtra pelo livro e pela marca do SRD', () => {
    const phb = language({});
    const xphb = language({ source: 'XPHB', srd: undefined, srd52: true });
    expect(isSrdLanguage(phb, 'srd-5.1')).toBe(true);
    expect(isSrdLanguage(xphb, 'srd-5.2')).toBe(true);
    expect(isSrdLanguage(phb, 'srd-5.2')).toBe(false);
    expect(isSrdLanguage(xphb, 'srd-5.1')).toBe(false);
    expect(isSrdLanguage(language({ srd: undefined }), 'srd-5.1')).toBe(false);
  });
});

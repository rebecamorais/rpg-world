import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { maskTags, restoreTags, unmaskTags } from './tags';

const ROOT = path.resolve(import.meta.dirname, '../../../..');
const texts = (file: string): string[] => {
  const out: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === 'string') out.push(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(JSON.parse(readFileSync(path.join(ROOT, file), 'utf8')));
  return out;
};

describe('maskTags', () => {
  it('wraps display text and hides dice, DCs and damage', () => {
    const { masked, slots } = maskTags(
      'You are {@condition Charmed|XPHB}, take {@damage 2d6} and make a {@dc 15} save.',
    );
    expect(masked).toBe('You are <t0>Charmed</t0>, take <t1/> and make a <t2/> save.');
    expect(slots.map((s) => s.opaque)).toEqual([false, true, true]);
  });

  it('uses the display part when there is one, the first part of filter and quickref rules', () => {
    expect(maskTags('{@variantrule Sphere [Area of Effect]|XPHB|Sphere}').masked).toBe(
      '<t0>Sphere</t0>',
    );
    expect(maskTags('a {@filter 10-foot pole|items}').masked).toBe('a <t0>10-foot pole</t0>');
    expect(maskTags('behind {@quickref Cover||3||total cover}').masked).toBe(
      'behind <t0>total cover</t0>',
    );
  });

  it('a tag with a tag inside is opaque as a whole', () => {
    const { masked, slots } = maskTags('{@b {@dice 1d6} extra}');
    expect(masked).toBe('<t0/>');
    expect(slots[0].opaque).toBe(true);
  });
});

describe('unmaskTags', () => {
  it('puts the translated display text in the display part, identifiers untouched', () => {
    const { slots } = maskTags('{@condition Charmed|XPHB} and {@quickref difficult terrain||3}');
    expect(unmaskTags('<t0>enfeitiçado</t0> e <t1>terreno difícil</t1>', slots)).toBe(
      '{@condition Charmed|XPHB|enfeitiçado} e {@quickref difficult terrain||3||terreno difícil}',
    );
  });

  it('filter, book, b and i show their first part: that is what changes', () => {
    const { slots } = maskTags('a {@filter 10-foot pole|items} and {@b bold}');
    expect(unmaskTags('uma <t0>vara de 3 metros</t0> e <t1>negrito</t1>', slots)).toBe(
      'uma {@filter vara de 3 metros|items} e {@b negrito}',
    );
  });

  it('round-trips every English text of both SRDs unchanged', () => {
    const all = [
      ...texts('content/dnd5e/srd-5.1/i18n/en/spells.json'),
      ...texts('content/dnd5e/srd-5.2/i18n/en/spells.json'),
      ...texts('content/dnd5e/srd-5.2/i18n/en/classes.json'),
    ];
    const changed = all.filter((text) => {
      const { masked, slots } = maskTags(text);
      return unmaskTags(masked, slots) !== text;
    });
    expect(changed).toEqual([]);
  });
});

describe('restoreTags', () => {
  const source = 'A {@condition restrained} creature takes {@damage 2d6} {@damage fire} damage.';
  const { slots } = maskTags(source);

  it('repairs, unmasks and checks tag parity with the source', () => {
    const result = restoreTags(
      'Uma criatura <t0>contida</t0> sofre <t1/> de dano <t2/>.',
      slots,
      source,
    );
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.text).toBe(
      'Uma criatura {@condition restrained||contida} sofre {@damage 2d6} de dano {@damage fire}.',
    );
  });

  it('display text with | or } is blocked before the tag is rebuilt', () => {
    expect(restoreTags('Uma <t0>contida|XPHB</t0> <t1/> <t2/>.', slots, source).ok).toBe(false);
    expect(restoreTags('Uma <t0>contida}</t0> <t1/> <t2/>.', slots, source).ok).toBe(false);
    expect(restoreTags('Uma <t0>{@b contida}</t0> <t1/> <t2/>.', slots, source).ok).toBe(false);
  });

  it('an emptied display text is blocked: the reader would see the English term', () => {
    expect(restoreTags('Uma criatura <t0></t0> sofre <t1/> de dano <t2/>.', slots, source).ok).toBe(
      false,
    );
    expect(
      restoreTags('Uma criatura <t0> </t0> sofre <t1/> de dano <t2/>.', slots, source).ok,
    ).toBe(false);
  });

  it('a lost opaque marker is blocked (wall-of-ice, demiplane)', () => {
    expect(restoreTags('Uma <t0>contida</t0> sofre <t1/> de dano.', slots, source)).toMatchObject({
      ok: false,
    });
  });

  it('a tag written by the model next to the markers fails the parity check', () => {
    const result = restoreTags(
      'Uma <t0>contida</t0> sofre <t1/> <t2/> e faz um {@saving throw}.',
      slots,
      source,
    );
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.reason).toMatch(/tag/);
  });
});

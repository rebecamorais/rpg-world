import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { SPELL_KEY } from '@shared/content/content-key';

import {
  type HomebrewSpellInput,
  SPELL_LIST_CLASSES,
  homebrewSpellInputSchema,
  homebrewSpellKey,
  parseHomebrewSpellKey,
} from './homebrew-spell';

const read = (path: string) => JSON.parse(readFileSync(join(process.cwd(), path), 'utf8'));

const ID = '0b6f8a2e-4c1d-4e5f-9a7b-1c2d3e4f5a6b';

const BOLT: HomebrewSpellInput = {
  name: 'Moonlit Bolt',
  edition: '2024',
  level: 1,
  school: 'evocation',
  classes: ['wizard', 'sorcerer'],
  components: ['V', 'S', 'M'],
  material: 'a sliver of silver',
  castingTime: 'action',
  castingValue: 1,
  rangeUnit: 'feet',
  rangeValue: 120,
  durationUnit: 'instantaneous',
  concentration: false,
  ritual: false,
  damageType: 'radiant',
  description: 'A bolt of moonlight. The target makes a {@condition blinded} check.',
  higherLevel: 'One more die per slot level above 1.',
};

const parse = (spell: unknown) => homebrewSpellInputSchema.safeParse(spell);
const errorPath = (spell: unknown) => parse(spell).error?.issues[0]?.path.join('.');

describe('chave da magia homebrew', () => {
  it('é `dnd5e:homebrew:spell:<uuid>`, passa no formato de magia e volta ao id', () => {
    const key = homebrewSpellKey(ID);
    expect(key).toBe(`dnd5e:homebrew:spell:${ID}`);
    expect(SPELL_KEY.test(key)).toBe(true);
    expect(parseHomebrewSpellKey(key)).toBe(ID);
  });

  it('não confunde item, SRD nem id que não é uuid', () => {
    expect(parseHomebrewSpellKey(`dnd5e:homebrew:item:${ID}`)).toBeNull();
    expect(parseHomebrewSpellKey('dnd5e:srd-5.2:spell:fireball')).toBeNull();
    expect(parseHomebrewSpellKey('dnd5e:homebrew:spell:fireball')).toBeNull();
  });
});

describe('magia homebrew válida', () => {
  it('aceita uma magia completa', () => {
    expect(parse(BOLT).success).toBe(true);
  });

  it('classes são opcionais e só as que têm lista de magias', () => {
    expect(parse({ ...BOLT, classes: [] }).success).toBe(true);
    expect(errorPath({ ...BOLT, classes: ['fighter'] })).toBe('classes.0');
    expect(errorPath({ ...BOLT, classes: ['Wizard'] })).toBe('classes.0');
    expect(errorPath({ ...BOLT, classes: ['wizard', 'wizard'] })).toBe('classes');
  });

  it('mecânica: null é aceito (tirar o bloco) em qualquer nível, um bloco vazio não', () => {
    for (const level of [0, 1])
      expect(parse({ ...BOLT, level, mechanics: null }).success).toBe(true);
    expect(errorPath({ ...BOLT, mechanics: {} })).toBe('mechanics.effects');
    expect(errorPath({ ...BOLT, mechanics: { effects: [] } })).toBe('mechanics.effects');
  });

  it('material só com o componente M', () => {
    expect(errorPath({ ...BOLT, components: ['V', 'S'] })).toBe('material');
    expect(parse({ ...BOLT, components: ['V', 'S'], material: undefined }).success).toBe(true);
  });

  it('número do alcance, da duração e do tempo só quando a unidade pede', () => {
    expect(errorPath({ ...BOLT, rangeValue: undefined })).toBe('rangeValue');
    expect(errorPath({ ...BOLT, rangeUnit: 'self' })).toBe('rangeValue');
    expect(errorPath({ ...BOLT, durationUnit: 'minute' })).toBe('durationValue');
    expect(parse({ ...BOLT, durationUnit: 'minute', durationValue: 10 }).success).toBe(true);
    expect(errorPath({ ...BOLT, castingValue: 2 })).toBe('castingValue');
    expect(parse({ ...BOLT, castingTime: 'minute', castingValue: 10 }).success).toBe(true);
  });

  it('recusa campos fora do schema, nível fora de 0 a 9 e texto grande demais', () => {
    expect(parse({ ...BOLT, formula: '8d6' }).success).toBe(false);
    expect(errorPath({ ...BOLT, level: 10 })).toBe('level');
    expect(errorPath({ ...BOLT, school: 'chronomancy' })).toBe('school');
    expect(errorPath({ ...BOLT, description: 'x'.repeat(4001) })).toBe('description');
    expect(errorPath({ ...BOLT, name: '   ' })).toBe('name');
  });
});

describe('o mesmo vocabulário das magias do SRD', () => {
  // Every SRD spell, written as a homebrew one, passes: the editor never refuses what the books do
  for (const source of ['srd-5.1', 'srd-5.2']) {
    it(`todas as magias do ${source} passam no schema homebrew`, () => {
      const data: Record<string, unknown>[] = read(`content/dnd5e/${source}/spells.json`);
      const texts: Record<string, Record<string, string>> = read(
        `content/dnd5e/${source}/i18n/en/spells.json`,
      );
      const refused = data.flatMap((spell) => {
        const text = texts[spell.id as string];
        const input = {
          name: text.name.slice(0, 80),
          edition: source === 'srd-5.1' ? '2014' : '2024',
          level: spell.level,
          school: spell.school,
          classes: spell.classes,
          components: spell.components,
          ...(text.material && { material: text.material.slice(0, 300) }),
          castingTime: spell.castingTime,
          castingValue: spell.castingValue,
          ...(text.trigger && { trigger: text.trigger }),
          rangeUnit: spell.rangeUnit,
          ...(spell.rangeValue !== null && { rangeValue: spell.rangeValue }),
          durationUnit: spell.durationUnit,
          ...(spell.durationValue !== null && { durationValue: spell.durationValue }),
          concentration: spell.concentration,
          ritual: spell.ritual,
          ...(spell.damageType !== null && { damageType: spell.damageType }),
          description: text.description.slice(0, 4000),
          ...(text.higherLevel && { higherLevel: text.higherLevel.slice(0, 1000) }),
        };
        const result = parse(input);
        return result.success ? [] : [`${spell.id}: ${result.error.issues[0].path.join('.')}`];
      });
      expect(refused).toEqual([]);
    });
  }

  it('as classes são ids do `classes.json` das duas edições, com magias', () => {
    for (const source of ['srd-5.1', 'srd-5.2']) {
      const classes: { id: string }[] = read(`content/dnd5e/${source}/classes.json`);
      const ids = classes.map((c) => c.id);
      for (const id of SPELL_LIST_CLASSES) expect(ids).toContain(id);
      const spells: { classes: string[] }[] = read(`content/dnd5e/${source}/spells.json`);
      expect(new Set(spells.flatMap((s) => s.classes))).toEqual(new Set(SPELL_LIST_CLASSES));
    }
  });
});

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { stripTags } from '@shared/content/tags';
import type { SpellMechanics } from '@shared/systems/dnd5e/content/spell-mechanics.schema';
import { spellDataSchema, spellTextSchema } from '@shared/systems/dnd5e/content/spell.schema';
import { resolveSpellMechanics } from '@shared/systems/dnd5e/dice/spell-mechanics';

import { readSpellCoverage } from '../../scripts/content/spell-coverage';
import {
  type SpellSourceId,
  diceLeftOut,
  digestOf,
  hasRollSigns,
  mechanicsFromText,
} from '../../scripts/content/spell-mechanics';
import { SPELL_REVIEW } from '../../scripts/content/spell-mechanics-review';

/*
 * The `mechanics` of the SRD spells (R401, docs/plans/2026-12-14-dados-de-magia-estruturados.md).
 * Every spell is in one state: it has `mechanics`, spell-mechanics-coverage.json says why it
 * doesn't, or its text has no roll at all. The PDFs aren't in the repository: the comparison with
 * them runs by hand (`npm run content:check-spells`) and leaves its mark in the same file.
 */

const read = (source: string, file: string): unknown =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, source, file), 'utf8'));

const bookOf = (source: SpellSourceId) => {
  const texts = z.record(z.string(), spellTextSchema).parse(read(source, 'i18n/en/spells.json'));
  return z
    .array(spellDataSchema)
    .parse(read(source, 'spells.json'))
    .map((spell) => {
      const { description, higherLevel = '' } = texts[spell.id];
      return { ...spell, text: stripTags(`${description}\n${higherLevel}`) };
    });
};
const BOOKS = { 'srd-5.1': bookOf('srd-5.1'), 'srd-5.2': bookOf('srd-5.2') };
const coverage = readSpellCoverage();

/**
 * Served texts that don't say it the way the SRD does (the 5.1 ones came from another source before
 * 5etools): the block is the PDF's all the same. p. 154 "must succeed on a Wisdom saving throw", and
 * p. 178-179 "the damage increases by 1d8 for each slot level above 2nd".
 */
const SERVED_TEXT_DIFFERS: Record<SpellSourceId, readonly string[]> = {
  'srd-5.1': ['hold-monster', 'shatter'],
  'srd-5.2': [],
};

describe.each([
  // How many had `mechanics` when they came in (#400): a number that only goes up
  { source: 'srd-5.1', atLeast: 95 },
  { source: 'srd-5.2', atLeast: 118 },
] as const)('mecânica das magias do $source', ({ source, atLeast }) => {
  const spells = BOOKS[source];
  const { leftOut, checked } = coverage[source];
  const withMechanics = spells.flatMap(({ mechanics, ...spell }) =>
    mechanics ? [{ ...spell, mechanics }] : [],
  );
  const ids = withMechanics.map(({ id }) => id).sort();

  it('toda magia está num estado só: com mecânica, fora com motivo, ou sem nada a rolar', () => {
    const known = new Set(spells.map(({ id }) => id));
    expect(Object.keys(leftOut).filter((id) => !known.has(id))).toEqual([]);
    expect(ids.filter((id) => id in leftOut)).toEqual([]);
    const unexplained = spells.filter(
      ({ id, mechanics, text }) => !mechanics && !(id in leftOut) && hasRollSigns(text),
    );
    expect(
      unexplained.map(({ id }) => id),
      'com rolagem no texto, sem mecânica nem motivo em spell-mechanics-coverage.json',
    ).toEqual([]);
    const needless = spells.filter(({ id, text }) => id in leftOut && !hasRollSigns(text));
    expect(needless.map(({ id }) => id)).toEqual([]);
  });

  it('a cobertura só sobe, e cada bloco é o que foi conferido no PDF', () => {
    expect(ids.length).toBeGreaterThanOrEqual(atLeast);
    expect(Object.keys(checked).sort()).toEqual(ids);
    const changed = withMechanics.filter(
      ({ id, mechanics }) => checked[id].digest !== digestOf(mechanics),
    );
    expect(
      changed.map(({ id }) => id),
      'mudaram depois da conferência: rode npm run content:check-spells',
    ).toEqual([]);
  });

  it('o texto servido diz o mesmo que o bloco, sem dado sobrando', () => {
    const differs = withMechanics.filter((spell) => {
      try {
        expect(mechanicsFromText(source, spell, spell.text)).toEqual(spell.mechanics);
        expect(diceLeftOut(source, spell.id, spell.mechanics, spell.text)).toEqual([]);
        return false;
      } catch {
        return true;
      }
    });
    expect(differs.map(({ id }) => id)).toEqual(SERVED_TEXT_DIFFERS[source]);
  });

  it('a revisão à mão só fala de magias que têm mecânica', () => {
    expect(Object.keys(SPELL_REVIEW[source]).filter((id) => !ids.includes(id))).toEqual([]);
  });

  it('todo bloco resolve em fórmulas do motor em qualquer espaço ou nível de personagem', () => {
    for (const { level, mechanics } of withMechanics) {
      const casts =
        level === 0
          ? [1, 5, 11, 17].map((characterLevel) => ({ characterLevel }))
          : Array.from({ length: 10 - level }, (_, i) => ({
              slotLevel: level + i,
              characterLevel: 1,
            }));
      for (const cast of casts) {
        const { effects } = resolveSpellMechanics(mechanics, { spellLevel: level, ...cast });
        for (const { formula } of effects) expect(formula).toMatch(/^(\d+d\d+( \+ \d+)?|\d+)$/);
      }
    }
  });
});

/** One spell, read by a person in the PDF: the page, its own level, and how it grows. */
interface Sample {
  id: string;
  page: number;
  mechanics: SpellMechanics;
}

const slot = (add: string, every: 1 | 2 = 1) => ({ scaling: { by: 'slot', every, add } }) as const;
const cantrip = (die: string) =>
  ({
    formula: `1${die}`,
    scaling: { by: 'character', at: { '5': `2${die}`, '11': `3${die}`, '17': `4${die}` } },
  }) as const;
const DEX_HALF = { ability: 'DEX', onSuccess: 'half' } as const;
const FORCE = { kind: 'damage', damageType: 'force' } as const;
const FIRE = { kind: 'damage', damageType: 'fire' } as const;
const RADIANT = { kind: 'damage', damageType: 'radiant' } as const;

const SAME_IN_BOTH = {
  fireball: { save: DEX_HALF, effects: [{ ...FIRE, formula: '8d6', ...slot('1d6') }] },
  'fire-bolt': { attack: 'ranged', effects: [{ ...FIRE, ...cantrip('d10') }] },
  'magic-missile': {
    projectiles: { count: 3, scaling: { by: 'slot', every: 1, add: 1 } },
    effects: [{ ...FORCE, formula: '1d4 + 1' }],
  },
  'scorching-ray': {
    attack: 'ranged',
    projectiles: { count: 3, scaling: { by: 'slot', every: 1, add: 1 } },
    effects: [{ ...FIRE, formula: '2d6' }],
  },
  'guiding-bolt': {
    attack: 'ranged',
    effects: [{ ...RADIANT, formula: '4d6', ...slot('1d6') }],
  },
  'sacred-flame': {
    save: { ability: 'DEX', onSuccess: 'none' },
    effects: [{ ...RADIANT, ...cantrip('d8') }],
  },
  'eldritch-blast': {
    attack: 'ranged',
    projectiles: { count: 1, scaling: { by: 'character', at: { '5': 2, '11': 3, '17': 4 } } },
    effects: [{ ...FORCE, formula: '1d10' }],
  },
  heal: { effects: [{ kind: 'healing', formula: '70', ...slot('10') }] },
} satisfies Record<string, SpellMechanics>;

const heals = (formula: string): SpellMechanics => ({
  effects: [{ kind: 'healing', formula, addAbility: true, ...slot(formula) }],
});
const spiritualWeapon = (every: 1 | 2): SpellMechanics => ({
  attack: 'melee',
  effects: [{ ...FORCE, formula: '1d8', addAbility: true, ...slot('1d8', every) }],
  repeats: true,
});

const SAMPLES: Record<SpellSourceId, Sample[]> = {
  'srd-5.1': [
    { id: 'fireball', page: 144, mechanics: SAME_IN_BOTH.fireball },
    { id: 'fire-bolt', page: 144, mechanics: SAME_IN_BOTH['fire-bolt'] },
    { id: 'magic-missile', page: 161, mechanics: SAME_IN_BOTH['magic-missile'] },
    { id: 'scorching-ray', page: 176, mechanics: SAME_IN_BOTH['scorching-ray'] },
    { id: 'guiding-bolt', page: 151, mechanics: SAME_IN_BOTH['guiding-bolt'] },
    { id: 'sacred-flame', page: 176, mechanics: SAME_IN_BOTH['sacred-flame'] },
    { id: 'eldritch-blast', page: 139, mechanics: SAME_IN_BOTH['eldritch-blast'] },
    { id: 'heal', page: 153, mechanics: SAME_IN_BOTH.heal },
    { id: 'cure-wounds', page: 132, mechanics: heals('1d8') },
    { id: 'healing-word', page: 153, mechanics: heals('1d4') },
    { id: 'spiritual-weapon', page: 182, mechanics: spiritualWeapon(2) },
    {
      id: 'flame-strike',
      page: 145,
      // "the fire damage or the radiant damage (your choice) increases by 1d6"
      mechanics: {
        save: DEX_HALF,
        effects: [
          { ...FIRE, formula: '4d6' },
          { ...RADIANT, formula: '4d6' },
        ],
        partial: ['upcast-choice'],
      },
    },
  ],
  'srd-5.2': [
    { id: 'fireball', page: 131, mechanics: SAME_IN_BOTH.fireball },
    { id: 'fire-bolt', page: 132, mechanics: SAME_IN_BOTH['fire-bolt'] },
    { id: 'magic-missile', page: 146, mechanics: SAME_IN_BOTH['magic-missile'] },
    { id: 'scorching-ray', page: 159, mechanics: SAME_IN_BOTH['scorching-ray'] },
    { id: 'guiding-bolt', page: 138, mechanics: SAME_IN_BOTH['guiding-bolt'] },
    { id: 'sacred-flame', page: 159, mechanics: SAME_IN_BOTH['sacred-flame'] },
    { id: 'eldritch-blast', page: 127, mechanics: SAME_IN_BOTH['eldritch-blast'] },
    { id: 'heal', page: 139, mechanics: SAME_IN_BOTH.heal },
    { id: 'cure-wounds', page: 121, mechanics: heals('2d8') },
    { id: 'healing-word', page: 139, mechanics: heals('2d4') },
    { id: 'spiritual-weapon', page: 165, mechanics: spiritualWeapon(1) },
    {
      id: 'flame-strike',
      page: 132,
      // "The Fire damage and the Radiant damage increase by 1d6"
      mechanics: {
        save: DEX_HALF,
        effects: [
          { ...FIRE, formula: '5d6', ...slot('1d6') },
          { ...RADIANT, formula: '5d6', ...slot('1d6') },
        ],
      },
    },
  ],
};

describe.each(['srd-5.1', 'srd-5.2'] as const)('amostra lida à mão no PDF do %s', (source) => {
  it.each(SAMPLES[source])('$id (p. $page)', ({ id, page, mechanics }) => {
    expect(BOOKS[source].find((spell) => spell.id === id)?.mechanics).toEqual(mechanics);
    expect(coverage[source].checked[id].page).toBe(page);
  });

  it('o que roda em volta do texto também foi lido: o que repete, o que falta e o que o sucesso faz', () => {
    const mechanicsOf = (id: string) => BOOKS[source].find((spell) => spell.id === id)?.mechanics;
    // The half in Storm of Vengeance's text is the later lightning's
    expect(mechanicsOf('storm-of-vengeance')?.save?.onSuccess).toBe('none');
    // "increases by 2d6, and the damage from passing through … increases by 1d6"
    expect(mechanicsOf('wall-of-ice')?.effects[0].scaling).toEqual(slot('2d6').scaling);
    // Nothing at the cast in 2014; each creature in the area saves when it appears in 2024
    const moonbeam = mechanicsOf('moonbeam');
    expect(moonbeam?.repeats).toBe(source === 'srd-5.1' ? undefined : true);
    // Only a later turn or an area entered: never shown as a hit of the cast
    for (const id of ['spirit-guardians', 'flaming-sphere', 'glyph-of-warding']) {
      expect(coverage[source].leftOut[id]).toBe('ongoing');
    }
  });
});

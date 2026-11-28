import { describe, expect, it } from 'vitest';

import { MATCHERS, foldAccents, loadGlossary, parseCsv } from './glossary';

const entries = loadGlossary();
const byId = (id: string) => {
  const entry = entries.find((e) => e.id === id);
  if (!entry) throw new Error(`no entry ${id}`);
  return entry;
};
const hits = (re: RegExp, text: string) => {
  re.lastIndex = 0;
  return re.test(text);
};

describe('parseCsv', () => {
  it('reads quoted fields with commas and doubled quotes', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\n')).toEqual([{ a: 'x, y', b: 'say "hi"' }]);
  });
});

describe('loadGlossary', () => {
  it('reads the decisions: 12 approved required rows, all with a hand-written matcher', () => {
    const approved = entries.filter((e) => e.status === 'approved' && e.enforcement === 'required');
    expect(approved).toHaveLength(12);
    expect(approved.filter((e) => !MATCHERS[e.id]).map((e) => e.id)).toEqual([]);
  });

  it('leaves out rows with no target and advisory rows', () => {
    expect(entries.some((e) => !e.target || e.enforcement === 'advisory')).toBe(false);
  });

  it('every hand-written matcher names a row of the CSV', () => {
    const ids = new Set(entries.map((e) => e.id));
    expect(Object.keys(MATCHERS).filter((id) => !ids.has(id))).toEqual([]);
  });

  it('scopes come from the decisions', () => {
    expect(byId('saving throw').scope).toEqual(['rules', 'ui']);
    expect(byId('fire (damage type)').scope).toEqual(['rules']);
  });
});

describe('matchers of the approved rows', () => {
  it('damage types count only next to "damage"', () => {
    const cold = byId('cold (damage type)');
    expect(hits(cold.source, 'takes 3d6 cold damage')).toBe(true);
    expect(hits(cold.source, 'fire, cold, or lightning damage')).toBe(true);
    expect(hits(cold.source, 'in cold weather')).toBe(false);
    expect(hits(cold.accepted, foldAccents('dano gélido'))).toBe(true);
    expect(hits(cold.accepted, foldAccents('dano de frio'))).toBe(false);
  });

  it('DM and GM are case-sensitive', () => {
    expect(hits(byId('DM').source, 'the DM decides')).toBe(true);
    expect(hits(byId('DM').source, 'admin')).toBe(false);
    expect(hits(byId('GM').accepted, foldAccents('o Mestre decide'))).toBe(true);
  });

  it('spell level is the level of a spell or slot, not of a character', () => {
    const level = byId('level (spell level / slot level)');
    expect(hits(level.source, 'using a spell slot of 3rd level or higher')).toBe(true);
    expect(hits(level.source, 'a 1st-level spell')).toBe(true);
    expect(hits(level.source, 'At Higher Levels.')).toBe(true);
    expect(hits(level.source, 'when you reach 5th level')).toBe(false);
    expect(hits(level.accepted, foldAccents('espaço de magia de 3º nível'))).toBe(true);
    expect(hits(level.accepted, foldAccents('magia de 3º círculo'))).toBe(false);
  });

  it('roll is the verb, not the attack roll', () => {
    const roll = byId('roll (verb)');
    expect(hits(roll.source, 'roll a d20')).toBe(true);
    expect(hits(roll.source, 'make an attack roll')).toBe(false);
    expect(hits(roll.source, 'you can replace the number you roll with a 15')).toBe(true);
    expect(hits(roll.source, 'rolling along the surface of the ground')).toBe(false);
    expect(hits(roll.source, 'forcing a reroll of any roll made within the last round')).toBe(
      false,
    );
    expect(hits(roll.source, 'rolling a d20')).toBe(true);
    expect(hits(roll.accepted, foldAccents('role um d20'))).toBe(true);
    expect(hits(roll.accepted, foldAccents('jogue um d20'))).toBe(false);
  });
});

describe('derived matchers (warnings only)', () => {
  it('accept plural and gender forms of the target', () => {
    const action = byId('bonus action');
    expect(hits(action.source, 'as a bonus action')).toBe(true);
    expect(hits(action.accepted, foldAccents('duas ações bônus'))).toBe(true);
    const charmed = byId('charmed');
    expect(hits(charmed.accepted, foldAccents('ela fica enfeitiçada'))).toBe(true);
  });
});

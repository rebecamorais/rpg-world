import { describe, expect, it } from 'vitest';

import { undisclosedParts, undisclosedWhat } from './undisclosed-action';

describe('undisclosedWhat', () => {
  it.each([
    ['action:gen:dnd5e:srd-5.1:item:dagger:melee:attack', 'action:undisclosed:attack'],
    ['action:00000000-0000-4000-8000-000000000001:attack', 'action:undisclosed:attack'],
    // The damage line goes too: it would tell a second damage exists
    ['action:gen:dnd5e:srd-5.1:item:longsword:melee:damage:1', 'action:undisclosed:damage:0'],
    ['action:00000000-0000-4000-8000-000000000001:damage:12', 'action:undisclosed:damage:0'],
    // A spell attack names the spell; it says only "attack", not even that it was a spell
    ['spell:dnd5e:srd-5.1:spell:fire-bolt:attack', 'action:undisclosed:attack'],
    [
      'spell:dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000001:attack',
      'action:undisclosed:attack',
    ],
  ])('%s vira %s', (what, expected) => {
    expect(undisclosedWhat(what)).toBe(expected);
  });

  it.each([
    'skill:stealth',
    'save:DEX',
    'initiative',
    'free:1d20 + DEX',
    // Only a whole action id counts, from its start to its end
    'free:action:x:attack',
    'action:x:attack:more',
    'free:spell:x:attack',
  ])('%s não nomeia ação nenhuma: fica igual', (what) => {
    expect(undisclosedWhat(what)).toBe(what);
  });
});

describe('undisclosedParts', () => {
  const d20 = { kind: 'dice', sign: 1, count: 1, faces: 20, rolls: [12], subtotal: 12 } as const;
  const SPELL = 'spell:dnd5e:srd-5.1:spell:fire-bolt:attack';

  it('ataque de magia: as partes com nome viram um número só, com o mesmo total', () => {
    const parts = [
      d20,
      { kind: 'tag', sign: 1, tag: 'INT', label: 'rolls.parts.INT', value: 3 },
      { kind: 'tag', sign: 1, tag: 'PROF', label: 'rolls.parts.PROF', value: 3 },
    ] as const;
    const shown = undisclosedParts(SPELL, [...parts]);
    expect(shown).toEqual([d20, { kind: 'number', sign: 1, value: 6 }]);
    expect(JSON.stringify(shown)).not.toMatch(/spell|INT|PROF/i);
  });

  it('o valor fixo salvo (SPELL_ATTACK) também some', () => {
    const fixed = {
      kind: 'tag',
      sign: 1,
      tag: 'SPELL_ATTACK',
      label: 'rolls.parts.sheetSpellAttack',
      value: 7,
    } as const;
    expect(JSON.stringify(undisclosedParts(SPELL, [d20, fixed]))).not.toMatch(/spell/i);
  });

  it('modificador negativo e zero', () => {
    const minus = { kind: 'tag', sign: 1, tag: 'INT', label: 'x', value: -1 } as const;
    expect(undisclosedParts(SPELL, [d20, minus])).toEqual([
      d20,
      { kind: 'number', sign: -1, value: 1 },
    ]);
    const zero = { kind: 'tag', sign: 1, tag: 'INT', label: 'x', value: 0 } as const;
    expect(undisclosedParts(SPELL, [d20, zero])).toEqual([d20]);
  });

  it('as outras rolagens ficam como estão', () => {
    const parts = [d20, { kind: 'tag', sign: 1, tag: 'STR', label: 'x', value: 2 } as const];
    expect(undisclosedParts('action:x:attack', parts)).toBe(parts);
    // Only the whole id: a longer one that starts the same is not a spell attack
    expect(undisclosedParts('spell:x:attack:damage', parts)).toBe(parts);
  });
});

import { describe, expect, it } from 'vitest';

import { rollKind } from './roll-kind';

describe('rollKind', () => {
  it.each([
    ['attack', 'action:a1:attack', 'attack'],
    ['damage', 'action:a1:damage:0', 'damage'],
    // An NPC's, as the party hears it
    ['damage', 'action:undisclosed:healing', 'healing'],
    ['damage', 'spell:dnd5e:srd-5.1:spell:cure-wounds:healing:0:1', 'healing'],
    ['damage', 'spell:dnd5e:srd-5.1:spell:fireball:damage:0:3', 'damage'],
    // A name with the word in it heals nobody
    ['damage', 'action:gen:dnd5e:srd-5.1:item:healing:melee:damage:0', 'damage'],
    ['check', 'initiative', 'check'],
    ['save', 'save:DEX', 'save'],
    ['free', 'free:1d100', 'free'],
    ['free', 'revealed', 'revealed'],
  ] as const)('%s, %s: %s', (type, what, kind) => {
    expect(rollKind({ type, what })).toBe(kind);
  });
});

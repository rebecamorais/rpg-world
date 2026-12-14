import { describe, expect, it, matchClassIds } from 'vitest';

import { matchClassId, matchClassIds, normalizeName } from './class-match';

describe('matchClassId', () => {
  it.each([
    ['bard', 'bard'],
    [' Bard ', 'bard'],
    ['Bardo', 'bard'],
    ['Barda 3', 'bard'],
    ['Clériga 5', 'cleric'],
    ['Paladino/Bruxo', 'paladin'],
    ['Hechicera', 'sorcerer'],
    ['WIZARD', 'wizard'],
  ])('%s → %s', (text, expected) => {
    expect(matchClassId(text)).toBe(expected);
  });

  it.each([[''], [null], [undefined], ['Artífice'], ['Magoado']])('%s não é classe', (text) => {
    expect(matchClassId(text)).toBeNull();
  });
});

describe('normalizeName', () => {
  it('sem acento, minúsculo, palavras com um espaço', () => {
    expect(normalizeName('  Meio-Élfo  5 ')).toBe('meio elfo');
  });
});

describe('matchClassIds', () => {
  it.each([
    ['Paladino/Bruxo', ['paladin', 'warlock']],
    ['Wizard 3 / Cleric 2', ['wizard', 'cleric']],
    ['Mago 5', ['wizard']],
    ['Mago Mago', ['wizard']],
    ['Hexblade', []],
    ['', []],
  ])('%s → %j', (text, ids) => {
    expect(matchClassIds(text)).toEqual(ids);
  });
});

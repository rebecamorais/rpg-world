import { describe, expect, it } from 'vitest';

import { SOURCES } from '@shared/content/source-manifest';

import { SOURCE_EDITION, editionOfKey, toEdition } from './editions';

describe('editionOfKey', () => {
  it.each([
    ['dnd5e:srd-5.1:spell:fireball', '2014'],
    ['dnd5e:srd-5.2:spell:fireball', '2024'],
    ['dnd5e:homebrew-x:spell:fireball', null],
    ['nope', null],
  ])('%s → %s', (key, edition) => {
    expect(editionOfKey(key)).toBe(edition);
  });
});

describe('SOURCE_EDITION and toEdition', () => {
  it('matches the manifests', () => {
    expect(Object.fromEntries(SOURCES.map((s) => [s.id, s.edition]))).toEqual(SOURCE_EDITION);
  });

  it('rejects an unknown edition', () => {
    expect(() => toEdition('2030')).toThrow();
    expect(toEdition('2024')).toBe('2024');
  });
});

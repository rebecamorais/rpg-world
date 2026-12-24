import { afterEach, describe, expect, it, vi } from 'vitest';

import { applyOwnerMark, isOwnerBrowser, isPublicPath, redactAnalyticsUrl } from './analytics';

const UUID = '11111111-2222-4333-8444-555555555555';
const ORIGIN = 'https://rpgworldapp.com';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('redactAnalyticsUrl', () => {
  it.each([
    [`/system/dnd5e/character/${UUID}/spells`, '/system/dnd5e/character/[id]/spells'],
    [`/en/parties/${UUID}/characters/${UUID}`, '/en/parties/[id]/characters/[id]'],
    [`/parties/${UUID.toUpperCase()}`, '/parties/[id]'],
    ['/parties/join/AbC123xy', '/parties/join/[code]'],
    ['/sv/parties/join/AbC123xy/', '/sv/parties/join/[code]/'],
  ])('tira o ID ou o código de %s', (path, clean) => {
    expect(redactAnalyticsUrl(ORIGIN + path)).toBe(ORIGIN + clean);
  });

  it('tira a query e o hash, que podem levar IDs, códigos e tokens', () => {
    const url = `${ORIGIN}/login?next=%2Fparties%2Fjoin%2FAbC123xy&party=${UUID}#token`;

    expect(redactAnalyticsUrl(url)).toBe(`${ORIGIN}/login`);
  });

  it('mantém os utm_, que dizem de onde a visita veio', () => {
    expect(redactAnalyticsUrl(`${ORIGIN}/?utm_source=discord&x=1`)).toBe(
      `${ORIGIN}/?utm_source=discord`,
    );
  });
});

describe('isPublicPath', () => {
  it.each(['/', '/en', '/features', '/pt/features/', '/login', '/demo', '/pt/demo/characters/a'])(
    '%s é pública',
    (path) => expect(isPublicPath(path)).toBe(true),
  );

  it.each([
    '/characters',
    '/parties',
    '/parties/join/AbC123xy',
    '/delete-account',
    // The form ends in a client-side navigation into the app, already signed in
    '/reset-password',
    '/demonstration',
    `/system/dnd5e/character/${UUID}`,
  ])('%s não é', (path) => expect(isPublicPath(path)).toBe(false));
});

describe('marca da dona', () => {
  it('?analytics=off liga a marca e ?analytics=on desliga', () => {
    expect(applyOwnerMark('?analytics=off')).toBe(true);
    expect(isOwnerBrowser()).toBe(true);

    expect(applyOwnerMark('?analytics=on')).toBe(true);
    expect(isOwnerBrowser()).toBe(false);
  });

  it.each(['', '?analytics=nope', '?other=off'])('%s não muda nada', (search) => {
    applyOwnerMark('?analytics=off');

    expect(applyOwnerMark(search)).toBe(false);
    expect(isOwnerBrowser()).toBe(true);
  });

  it('com o armazenamento bloqueado não quebra e não marca', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(() => applyOwnerMark('?analytics=off')).not.toThrow();
    expect(isOwnerBrowser()).toBe(false);
  });
});

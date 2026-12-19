import { NextRequest } from 'next/server';

import { describe, expect, it } from 'vitest';

import { requestLocale } from './request-locale';

const request = (headers: Record<string, string>) =>
  new NextRequest('https://rpg.test/api/x', { headers });

describe('idioma de um pedido à API', () => {
  it.each<[string, Record<string, string>, string]>([
    [
      'o do cookie vence o do navegador',
      { cookie: 'NEXT_LOCALE=en', 'accept-language': 'pt-BR' },
      'en',
    ],
    ['sem cookie, o do navegador', { 'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8' }, 'pt'],
    [
      'cookie com idioma desconhecido: o do navegador',
      { cookie: 'NEXT_LOCALE=xx', 'accept-language': 'pt' },
      'pt',
    ],
    ['o de maior peso, em qualquer ordem', { 'accept-language': 'en;q=0.5, pt;q=0.9' }, 'pt'],
    ['pula o que o app não serve', { 'accept-language': 'sv-SE, pt;q=0.3' }, 'pt'],
    ['q=0 é recusa', { 'accept-language': 'pt;q=0, sv' }, 'en'],
    ['nada servido', { 'accept-language': 'sv, *;q=0.1' }, 'en'],
    ['sem nada', {}, 'en'],
  ])('%s', (_label, headers, locale) => {
    expect(requestLocale(request(headers))).toBe(locale);
  });
});

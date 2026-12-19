import { existsSync } from 'node:fs';
import { render } from 'react-email';
import { describe, expect, it } from 'vitest';

import en from '../../../../../messages/en.json';
import pt from '../../../../../messages/pt.json';
import { type AuthEmailKind, authEmail } from './auth-email';

const LINK = 'https://rpg.test/api/auth/confirm?locale=pt&token_hash=abc&type=signup';
const KINDS = Object.keys(en.emails).filter((key) => key !== 'footer') as AuthEmailKind[];

/** What the person reads: no tags, and the entities as characters. */
const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&#x27;', "'")
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ');

describe.each([
  ['en', en],
  ['pt', pt],
] as const)('e-mails em %s', (locale, messages) => {
  it.each(KINDS)('%s: assunto, textos e o link, no idioma', async (kind) => {
    const { subject, react } = await authEmail(kind, LINK, locale);
    const html = await render(react);
    const { subject: expected, ...texts } = messages.emails[kind];

    expect(subject).toBe(expected);
    expect(html).toMatch(new RegExp(`<html[^>]* lang="${locale}"`));
    for (const text of Object.values(texts)) expect(textOf(html)).toContain(text);
    expect(html).toContain(`href="${LINK.replaceAll('&', '&amp;')}"`);
  });
});

it('idioma que o app não serve sai em inglês', async () => {
  const { subject, react } = await authEmail('magicLink', LINK, 'xx');
  expect(subject).toBe(en.emails.magicLink.subject);
  expect(await render(react)).toMatch(/<html[^>]* lang="en"/);
});

it('o logo do topo é um arquivo que o site serve, com o nome no lugar se a imagem não abrir', async () => {
  const html = await render((await authEmail('magicLink', LINK, 'en')).react);
  const [logo] = html.match(/<img[^>]*>/) ?? [];

  expect(logo).toContain('alt="RPG World"');
  const path = logo?.match(/src="https:\/\/www\.rpgworldapp\.com(\/[^"]+)"/)?.[1];
  expect(path && existsSync(`public${path}`)).toBe(true);
});

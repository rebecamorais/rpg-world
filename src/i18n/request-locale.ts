import { hasLocale } from 'next-intl';

import { type AppLocale, routing } from './routing';

/** `locale` when it is one of ours, else the default. */
export const resolveLocale = (locale: string | undefined): AppLocale =>
  hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;

/** The first of our languages the browser asks for, in its order of preference. */
function browserLocale(acceptLanguage: string | null): string | undefined {
  return (acceptLanguage ?? '')
    .split(',')
    .map((entry) => {
      const [tag, ...params] = entry.trim().toLowerCase().split(';');
      const q = params.find((param) => param.trim().startsWith('q='));
      return { language: tag.split('-')[0], weight: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter(({ language, weight }) => weight > 0 && hasLocale(routing.locales, language))
    .sort((a, b) => b.weight - a.weight)[0]?.language;
}

/**
 * The language an API request comes in, for what it sends out (e-mails, links): API routes have no
 * [locale] segment. The same choice the pages make: the language switcher's cookie, else the
 * browser's language.
 */
export function requestLocale(req: Request & { cookies: RequestCookies }): AppLocale {
  const cookie = req.cookies.get('NEXT_LOCALE')?.value;
  return hasLocale(routing.locales, cookie)
    ? cookie
    : resolveLocale(browserLocale(req.headers.get('accept-language')));
}

interface RequestCookies {
  get(name: string): { value: string } | undefined;
}

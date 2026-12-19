import en from '../../messages/en.json';
import { withFallback } from './messages';
import { type AppLocale, routing } from './routing';

/** A language's texts. What it doesn't have yet (or has empty) comes in English. */
export const loadMessages = async (locale: AppLocale): Promise<typeof en> =>
  locale === routing.defaultLocale
    ? en
    : withFallback((await import(`../../messages/${locale}.json`)).default, en);

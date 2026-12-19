import { getRequestConfig } from 'next-intl/server';

import { loadMessages } from './load-messages';
import { resolveLocale } from './request-locale';

// The locale is the one the proxy picked (the [locale] segment), never read from a cookie here:
// that would make every page dynamic. No component formats dates with next-intl, so the time zone
// is fixed.
export default getRequestConfig(async ({ requestLocale }) => {
  const locale = resolveLocale(await requestLocale);
  return { locale, timeZone: 'UTC', messages: await loadMessages(locale) };
});

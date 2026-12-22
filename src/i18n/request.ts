import { getRequestConfig } from 'next-intl/server';

import { loadMessages } from './load-messages';
import { resolveLocale } from './request-locale';

// The locale is the one the proxy picked (the [locale] segment), never read from a cookie here:
// that would make every page dynamic. The visitor's time zone isn't known
// here either, so it is fixed: whoever shows a time of day in the browser passes its own.
export default getRequestConfig(async ({ requestLocale }) => {
  const locale = resolveLocale(await requestLocale);
  return { locale, timeZone: 'UTC', messages: await loadMessages(locale) };
});

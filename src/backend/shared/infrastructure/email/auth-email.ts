import * as React from 'react';

import { loadMessages } from '@/i18n/load-messages';
import { resolveLocale } from '@/i18n/request-locale';
import { createTranslator } from 'next-intl';

import { AuthEmail } from './templates/AuthEmail';

/** Each e-mail's key under `emails` in messages/. */
export type AuthEmailKind =
  | 'confirmation'
  | 'passwordReset'
  | 'magicLink'
  | 'accountExists'
  | 'accountDeletion'
  | 'passwordChanged'
  | 'finishSignUp';

/** The subject and the body of an e-mail, in `locale` (English when it isn't one we serve). */
export async function authEmail(kind: AuthEmailKind, link: string, locale: string) {
  const language = resolveLocale(locale);
  const t = createTranslator({
    locale: language,
    messages: await loadMessages(language),
    namespace: 'emails',
  });
  const subject = t(`${kind}.subject`);
  return {
    subject,
    react: React.createElement(AuthEmail, {
      locale: language,
      subject,
      link,
      text: {
        title: t(`${kind}.title`),
        intro: t(`${kind}.intro`),
        button: t(`${kind}.button`),
        note: t(`${kind}.note`),
        footer: t('footer'),
      },
    }),
  };
}

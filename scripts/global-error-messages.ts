import en from '../messages/en.json';
import pt from '../messages/pt.json';
import { withFallback } from '../src/i18n/messages';

/** The few strings app/global-error.tsx shows, copied out of the message files. */
export const GLOBAL_ERROR_MESSAGES_FILE =
  'src/frontend/constants/global-error-messages.generated.ts';

type Messages = typeof en;

const pick = ({ errorPage, common }: Messages) => ({
  title: errorPage.title,
  description: errorPage.description,
  reference: errorPage.reference,
  retry: common.retry,
});

/**
 * The global error page says it in English and Portuguese at once. It is a Client Component, and
 * importing messages/*.json there ships both whole files to the browser on every page, so it reads
 * this copy instead. Portuguese is completed with English, as the app does.
 */
export const buildGlobalErrorMessages = () => ({
  en: pick(en),
  pt: pick(withFallback(pt, en)),
});

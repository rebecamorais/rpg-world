'use client';

import { useEffect, useLayoutEffect } from 'react';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { GLOBAL_ERROR_MESSAGES } from '@frontend/constants/global-error-messages.generated';
import { fontVariables } from '@frontend/lib/fonts';
import { THEME_SCRIPT, themeFromCookie } from '@frontend/lib/theme';

import './globals.css';

const LANGUAGES = [
  { lang: 'en', page: GLOBAL_ERROR_MESSAGES.en },
  { lang: 'pt', page: GLOBAL_ERROR_MESSAGES.pt },
] as const;

/** The id Next gives a server error, the same one in the server logs. */
function digestOf(error: unknown): string | undefined {
  if (!(error instanceof Error) || !('digest' in error)) return undefined;
  return typeof error.digest === 'string' && error.digest ? error.digest : undefined;
}

/**
 * The root layout (app/[locale]/layout.tsx) itself failed: what it loads is gone, the language and
 * the translations with it. Like global-not-found, this page brings its own document, styles,
 * fonts and theme, and says it in English and Portuguese at once. A Client Component, so the copy
 * isn't from next-intl, and not from the message files either (the browser would get them whole on
 * every page): from the copy `npm run messages:global-error` takes of the keys it reads.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = digestOf(error);

  // Rendered in the browser (the layout failed after the page loaded), the inline script doesn't
  // run, and the new <html> lost the layout's data-theme: set it here, before paint
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = themeFromCookie(document.cookie);
  }, []);

  useEffect(() => {
    // Still in the browser's console, for whoever is debugging
    console.error(error);
  }, [error]);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Sets the chosen theme from its cookie before first paint */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <title>{`${GLOBAL_ERROR_MESSAGES.en.title} · ${GLOBAL_ERROR_MESSAGES.pt.title}`}</title>
      </head>
      <body
        className={`${fontVariables} bg-background text-foreground flex min-h-screen flex-col antialiased`}
      >
        <main className="flex flex-1 flex-col items-center justify-center gap-10 p-8 text-center">
          <AppIcon name="TriangleAlert" size={40} className="text-muted-foreground" aria-hidden />
          {LANGUAGES.map(({ lang, page }) => (
            <section key={lang} lang={lang} className="flex max-w-lg flex-col items-center gap-3">
              <h1 className="text-title">{page.title}</h1>
              <p className="text-muted-foreground">{page.description}</p>
              <Button onClick={() => retry()}>
                <AppIcon name="RotateCcw" size={16} aria-hidden />
                {page.retry}
              </Button>
            </section>
          ))}
          {digest && (
            <p className="text-caption text-muted-foreground">
              {LANGUAGES.map(({ page }) => page.reference.replace('{code}', digest)).join(' · ')}
            </p>
          )}
        </main>
      </body>
    </html>
  );
}

import type { Instrumentation } from 'next';

import { reportError } from '@backend/shared/infrastructure/alerts/error-alert';

/**
 * Server errors Next catches (Server Components, Route Handlers, Server Actions, proxy) go to the
 * Discord alerts channel when DISCORD_ALERTS_WEBHOOK_URL is set (#302). Headers and body are never
 * read: the alert carries the route, its type and the error, with ids and e-mails redacted.
 *
 * Next asks for async work here to be awaited; reportError never throws and gives up after a short
 * timeout, so a slow or broken Discord can't hold the server up for long.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  try {
    await reportError(err, {
      source: 'request',
      path: request.path,
      routePath: context.routePath,
      routeType: context.routeType,
      method: request.method,
    });
  } catch {
    // An alert must never become a second error
  }
};

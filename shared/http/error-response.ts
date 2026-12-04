import { after } from 'next/server';

import 'server-only';

import { AppError, AppErrorKind } from '@backend/shared/domain/AppError';
import { type ErrorAlert, reportError } from '@backend/shared/infrastructure/alerts/error-alert';

import { UNEXPECTED_ERROR } from './error-codes';
import { InvalidRequestError, ValidationIssue } from './validation';

const STATUS_BY_KIND: Record<AppErrorKind, number> = {
  validation: 400,
  not_found: 404,
  forbidden: 403,
  rate_limited: 429,
  conflict: 409,
};

export interface HttpError {
  status: number;
  body: { error: string; issues?: ValidationIssue[]; [detail: string]: unknown };
}

/** Where an unexpected error was caught, for its alert: the request, or the Server Action's name. */
export interface ErrorOrigin {
  req?: Request;
  action?: string;
}

function alertTarget({ req, action }: ErrorOrigin): Omit<ErrorAlert, 'errorName' | 'message'> {
  if (action) return { source: 'action', routePath: action };
  if (!req) return { source: 'api' };
  try {
    return { source: 'api', path: new URL(req.url).pathname, method: req.method };
  } catch {
    return { source: 'api', method: req.method };
  }
}

/**
 * Logs an unexpected error and alerts about it in Discord (#302). Next's onRequestError never sees
 * an error the code caught and answered, so this is where those alert. `after` sends it once the
 * response is out (valid in Route Handlers and Server Actions); outside a request scope it throws,
 * and the alert goes out unawaited. Never throws.
 */
export function reportUnexpected(err: unknown, origin: ErrorOrigin = {}): void {
  console.error('Unexpected error while handling request:', err);
  const target = alertTarget(origin);
  const send = () => reportError(err, target);
  try {
    after(send);
  } catch {
    void send();
  }
}

/**
 * Translates an error thrown by a use case into an HTTP status and response body.
 * Anything that is not an AppError is a bug or an infrastructure failure: it is logged, alerted
 * (see reportUnexpected) and answered as a generic 500, so database or provider messages never
 * reach the client. Pass `origin` so the alert says where it happened.
 */
export function errorToHttp(err: unknown, origin?: ErrorOrigin): HttpError {
  if (err instanceof InvalidRequestError) {
    return { status: 400, body: { error: err.code, issues: err.issues } };
  }

  if (err instanceof AppError) {
    return { status: STATUS_BY_KIND[err.kind], body: { ...err.details, error: err.code } };
  }

  reportUnexpected(err, origin);
  return { status: 500, body: { error: UNEXPECTED_ERROR } };
}

/** Error code safe to return to the client, e.g. from a server action. */
export function errorCode(err: unknown, origin?: ErrorOrigin): string {
  return errorToHttp(err, origin).body.error;
}

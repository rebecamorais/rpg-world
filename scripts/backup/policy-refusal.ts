import assert from 'node:assert/strict';

/** What supabase-js answers: the Data API has `code`, Storage has `status` and `statusCode`. */
interface Answer {
  data?: unknown;
  error: unknown;
}

/** Whether the server said no because of a policy or a right, and not because it is out. */
function isPolicyRefusal(error: unknown): boolean {
  const { code, status, statusCode, message } = (error ?? {}) as Record<string, unknown>;
  return (
    code === '42501' ||
    [status, statusCode].some((value) => String(value) === '403') ||
    /row-level security/i.test(String(message))
  );
}

/** A write that a policy must refuse: a timeout or a server error proves nothing. */
export function assertRefused({ error }: Answer, what: string) {
  assert.ok(error, what);
  assert.ok(isPolicyRefusal(error), 'failed, but not because of a policy');
}

/** Nothing seen or changed: an empty list without an error, or a refusal. */
export function assertNothing({ data, error }: Answer, what: string) {
  if (error) return assert.ok(isPolicyRefusal(error), 'failed, but not because of a policy');
  assert.deepEqual(data, [], what);
}

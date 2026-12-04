/**
 * Error code of the generic "something went wrong" answer. Kept apart from error-response.ts,
 * which is server-only (it sends alerts), so client components can import it.
 */
export const UNEXPECTED_ERROR = 'common_error_unexpected';

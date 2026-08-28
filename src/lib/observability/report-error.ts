/**
 * Structured console reporting for client-side repository mutation failures.
 *
 * Client → Supabase mutations have no server hop to log at, so a failed
 * `if (error)` branch that only throws leaves nothing in the console once
 * the page catches it and shows a generic Dutch message. This util is the
 * single structured sink for those failures, and the future seam for
 * wiring a remote error-reporting service (Sentry is installed but
 * deliberately left unwired pending DSN/env decisions).
 *
 * Always logs, in every build. Success paths must never call this.
 */

type PostgrestErrorLike = {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
};

function isPostgrestErrorLike(error: unknown): error is PostgrestErrorLike {
  return typeof error === 'object' && error !== null && 'code' in error && 'message' in error;
}

export function reportRepositoryError(context: string, error: unknown): void {
  if (isPostgrestErrorLike(error)) {
    const { code, message, details, hint } = error;
    console.error(`[repository] ${context}`, { code, message, details, hint });
    return;
  }

  console.error(`[repository] ${context}`, error);
}

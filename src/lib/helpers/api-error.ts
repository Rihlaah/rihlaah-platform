import { NextResponse } from 'next/server';

interface ApiErrorOptions {
  error?: unknown;
  context?: string;
  bookingId?: string;
}

function describeThrowable(error: unknown): { name: string; message: string } {
  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }
  return { name: typeof error, message: String(error) };
}

// Server-side only: the underlying exception is logged for the runtime logs
// but never reaches the response body.
function logUnderlyingError(status: number, options: ApiErrorOptions): void {
  if (options.error === undefined) {
    return;
  }
  console.error('[api-error]', {
    status,
    context: options.context,
    bookingId: options.bookingId,
    ...describeThrowable(options.error),
  });
}

export function apiError(
  userMessage: string,
  status: number,
  options?: ApiErrorOptions,
): NextResponse {
  if (options) {
    logUnderlyingError(status, options);
  }
  return NextResponse.json({ error: userMessage }, { status });
}

export const API_ERRORS = {
  UNAUTHORIZED: 'Unauthorized',
  NOT_FOUND: 'Resource not found',
  VALIDATION: 'Invalid request data',
  INTERNAL: 'Internal server error',
  RATE_LIMITED: 'Too many requests, please try again later',
  CONFIG: 'Server configuration error',
} as const;

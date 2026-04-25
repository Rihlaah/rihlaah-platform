import { NextResponse } from 'next/server';

interface ApiErrorOptions {
  error?: unknown;
  context?: string;
}

export function apiError(
  userMessage: string,
  status: number,
  options?: ApiErrorOptions,
): NextResponse {
  if (options?.error) {
    const prefix = options.context ? ` [${options.context}]` : '';
    console.error(`[API Error]${prefix}`, options.error);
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

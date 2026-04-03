import { NextResponse } from 'next/server';

export function apiError(
  userMessage: string,
  status: number,
  error?: unknown,
  context?: string,
): NextResponse {
  if (error) {
    console.error(`[API Error]${context ? ` [${context}]` : ''}`, error);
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

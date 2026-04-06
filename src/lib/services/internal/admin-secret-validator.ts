import { NextResponse } from 'next/server';

interface ValidationResult {
  authorized: boolean;
  errorResponse?: NextResponse;
}

function getExpectedSecret(): string | undefined {
  return process.env.ADMIN_SECRET;
}

export function validateAdminSecret(requestSecret: string | null): ValidationResult {
  const expectedSecret = getExpectedSecret();

  if (!expectedSecret) {
    console.error('[Internal API] ADMIN_SECRET not configured');
    return {
      authorized: false,
      errorResponse: NextResponse.json({ error: 'Server configuration error' }, { status: 500 }),
    };
  }

  if (!requestSecret || requestSecret !== expectedSecret) {
    return {
      authorized: false,
      errorResponse: NextResponse.json(
        { error: 'Unauthorized: Invalid admin secret' },
        { status: 401 },
      ),
    };
  }

  return { authorized: true };
}

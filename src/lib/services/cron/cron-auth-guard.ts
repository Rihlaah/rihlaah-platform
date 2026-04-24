import { type NextRequest } from 'next/server';

function readCronSecret(): string | undefined {
  return process.env.CRON_SECRET;
}

function extractBearerToken(authHeader: string | null): string {
  return authHeader?.trim() ?? '';
}

function isValidBearerToken(token: string, secret: string): boolean {
  return token === `Bearer ${secret.trim()}`;
}

/**
 * Strict bearer-only guard for daily-checks cron.
 * Requires a valid CRON_SECRET bearer token — no Vercel header fallback.
 */
export function validateStrictCronAuth(req: NextRequest): { authorized: boolean; reason?: string } {
  const secret = readCronSecret();

  if (!secret) {
    return { authorized: false, reason: 'CRON_SECRET not configured' };
  }

  const token = extractBearerToken(req.headers.get('authorization'));

  if (!token || !isValidBearerToken(token, secret)) {
    return { authorized: false, reason: 'Invalid or missing Authorization header' };
  }

  return { authorized: true };
}

/**
 * Flexible guard for update-pilgrim-status cron.
 * Accepts either a valid CRON_SECRET bearer token OR the x-vercel-cron header.
 */
export function validateFlexibleCronAuth(req: NextRequest): {
  authorized: boolean;
  reason?: string;
} {
  const isVercelCron = req.headers.get('x-vercel-cron') === '1';

  if (isVercelCron) {
    return { authorized: true };
  }

  const secret = readCronSecret();
  const token = extractBearerToken(req.headers.get('authorization'));

  if (secret && isValidBearerToken(token, secret)) {
    return { authorized: true };
  }

  if (!secret) {
    return { authorized: false, reason: 'CRON_SECRET not configured and no Vercel Cron header' };
  }

  return { authorized: false, reason: 'Invalid or missing Authorization header' };
}

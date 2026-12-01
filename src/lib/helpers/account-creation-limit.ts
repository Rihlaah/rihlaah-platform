import { consumeSharedRateLimit, rateLimitedResponse } from './shared-rate-limit';

import type { NextRequest, NextResponse } from 'next/server';

// Card #587: the two server calls that add a person with a login (organizer,
// pilgrim) share the budget of the removed the old create-user route route
// (UC-PLAT-011): 10 per 15 minutes per client IP, counted in Postgres.
const ACCOUNT_CREATION_BUCKET = 'create-user';
const ACCOUNT_CREATION_LIMIT = 10;
const ACCOUNT_CREATION_WINDOW_SECONDS = 900; // 15 minutes

function extractClientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

/** A 429 response when the caller used up the budget, else null. */
export async function refuseWhenAccountCreationLimited(
  request: NextRequest,
): Promise<NextResponse | null> {
  const decision = await consumeSharedRateLimit({
    bucket: ACCOUNT_CREATION_BUCKET,
    clientIp: extractClientIp(request),
    limit: ACCOUNT_CREATION_LIMIT,
    windowSeconds: ACCOUNT_CREATION_WINDOW_SECONDS,
  });
  return decision.allowed ? null : rateLimitedResponse(decision.retryAfterSeconds);
}

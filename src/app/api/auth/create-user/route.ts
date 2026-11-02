import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { consumeSharedRateLimit, rateLimitedResponse } from '@/lib/helpers/shared-rate-limit';
import { sendAlert } from '@/lib/monitoring/alert';
import { createAuthUser } from '@/lib/services/auth/auth-user-service';
import { assertOrganizerSession, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { createUserSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

const DEFAULT_PASSWORD = 'TempPassword123!';
const CREATE_USER_LIMIT = 10;
const CREATE_USER_WINDOW_SECONDS = 15 * 60;

function extractClientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
}

// UC-PLAT-011: one counter shared by every server instance (Postgres), not a
// per-instance Map that a second Vercel instance never sees.
async function refuseWhenRateLimited(request: NextRequest): Promise<NextResponse | null> {
  const decision = await consumeSharedRateLimit({
    bucket: 'create-user',
    clientIp: extractClientIp(request),
    limit: CREATE_USER_LIMIT,
    windowSeconds: CREATE_USER_WINDOW_SECONDS,
  });
  return decision.allowed ? null : rateLimitedResponse(decision.retryAfterSeconds);
}

export async function POST(request: NextRequest) {
  try {
    await assertOrganizerSession();

    const rateLimited = await refuseWhenRateLimited(request);
    if (rateLimited) {
      return rateLimited;
    }

    const body = await request.json();
    const validation = validateBody(createUserSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const { email, password = DEFAULT_PASSWORD } = validation.data;
    const result = await createAuthUser({ email, password });

    if (!result.success) {
      return apiError('Failed to create auth user', 400, {
        error: result.error,
        context: 'create-user',
      });
    }

    return NextResponse.json({
      success: true,
      userId: result.userId,
      wasAlreadyCreated: result.wasAlreadyCreated,
    });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.auth.create-user.unhandled',
      title: 'Unhandled error creating an auth user',
    });
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'create-user' });
  }
}

import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { sendAlert } from '@/lib/monitoring/alert';
import { isAuthUserOutsideOrganization } from '@/lib/services/auth/auth-user-organization-service';
import { createAuthUser } from '@/lib/services/auth/auth-user-service';
import { assertOrganizerSession, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { createUserSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

const DEFAULT_PASSWORD = 'TempPassword123!';
const HTTP_CONFLICT = 409;
const OTHER_ORGANIZATION_MESSAGE = 'Dit e-mailadres is al in gebruik bij een andere organisatie.';

// Never hand an organizer the id of an account that lives outside their organization.
async function refuseForeignAccount(
  result: { userId?: string; wasAlreadyCreated?: boolean },
  organizationId: string,
): Promise<NextResponse | null> {
  if (!result.wasAlreadyCreated || !result.userId) {
    return null;
  }
  if (!(await isAuthUserOutsideOrganization(result.userId, organizationId))) {
    return null;
  }
  return NextResponse.json({ error: OTHER_ORGANIZATION_MESSAGE }, { status: HTTP_CONFLICT });
}

export async function POST(request: NextRequest) {
  try {
    const caller = await assertOrganizerSession();

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const { success: allowed } = rateLimit(`create-user:${ip}`, 10, 15 * 60 * 1000);
    if (!allowed) {
      return apiError(API_ERRORS.RATE_LIMITED, 429);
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

    const refusal = await refuseForeignAccount(result, caller.organizationId);
    if (refusal) {
      return refusal;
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

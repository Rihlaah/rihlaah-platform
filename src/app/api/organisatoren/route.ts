import { NextResponse } from 'next/server';

import { refuseWhenAccountCreationLimited } from '@/lib/helpers/account-creation-limit';
import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { accountCreationErrorResponse } from '@/lib/services/auth/account-creation-response';
import { addOrganizer } from '@/lib/services/auth/add-organizer-service';
import { assertOrgMembership } from '@/lib/services/trip/trip-auth-guard';
import { addOrganizerSchema } from '@/lib/validations/account.schema';

import type { NextRequest } from 'next/server';

/**
 * Card #587: adds an organizer to the caller's organization. Replaces the
 * browser flow that called the old create-user route and wrote the users row with
 * the browser client. The answer is `{ success: true }` whether or not the
 * address already had a login; no account id leaves the server.
 */
async function handlePost(request: NextRequest) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const validation = await validateBodyInRequestLanguage(addOrganizerSchema, body);
    if (!validation.success) {
      return validation.response;
    }
    const actor = await assertOrgMembership(validation.data.organization_id);
    const rateLimited = await refuseWhenAccountCreationLimited(request);
    if (rateLimited) {
      return rateLimited;
    }
    await addOrganizer(validation.data, actor);
    return NextResponse.json({ success: true });
  } catch (error) {
    return accountCreationErrorResponse(error, 'organisatoren-add');
  }
}

export const POST = withFailedRequestLog('/api/organisatoren', handlePost);

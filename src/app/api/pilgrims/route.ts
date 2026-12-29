import { NextResponse } from 'next/server';

import { isAppDisabled } from '@/lib/auth/app-disabled';
import { appDisabledResponse } from '@/lib/auth/app-disabled-response';
import { refuseWhenAccountCreationLimited } from '@/lib/helpers/account-creation-limit';
import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { accountCreationErrorResponse } from '@/lib/services/auth/account-creation-response';
import { addPilgrim } from '@/lib/services/auth/add-pilgrim-service';
import { assertOrgMembership } from '@/lib/services/trip/trip-auth-guard';
import { addPilgrimSchema } from '@/lib/validations/account.schema';

import type { NextRequest } from 'next/server';

/**
 * Card #587: "Nieuwe pelgrim". Replaces the browser flow that called
 * the old create-user route, wrote users/pilgrims with the browser client and
 * rolled back through the old delete-user route. The answer is the same whether
 * or not the address already had a login; it carries the new pilgrims.id
 * (a row of the caller's own organization), never an account id.
 */
async function handlePost(request: NextRequest) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const validation = await validateBodyInRequestLanguage(addPilgrimSchema, body);
    if (!validation.success) {
      return validation.response;
    }
    const actor = await assertOrgMembership(validation.data.organization_id);
    const rateLimited = await refuseWhenAccountCreationLimited(request);
    if (rateLimited) {
      return rateLimited;
    }
    const pilgrimId = await addPilgrim(validation.data, actor);
    return NextResponse.json({ success: true, pilgrim_id: pilgrimId });
  } catch (error) {
    if (isAppDisabled(error)) {
      return appDisabledResponse();
    }
    return accountCreationErrorResponse(error, 'pilgrims-add');
  }
}

export const POST = withFailedRequestLog('/api/pilgrims', handlePost);

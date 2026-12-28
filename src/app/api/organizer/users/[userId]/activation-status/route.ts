import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { findOrganizationActivationStatus } from '@/lib/services/auth/account-activation-service';
import { assertOrganizerSession, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { isUuid } from '@/lib/utils/uuid';

import type { NextRequest } from 'next/server';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_SERVER_ERROR = 500;

// Card #618: whether a pilgrim or guide of the caller's organization still has
// to activate their account, so the profile only offers "Activatielink
// opnieuw versturen" while it can work. A user of another organization
// answers the same 404 as an unknown one.
async function handleGet(
  _request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const { userId } = await params;
    const translate = await getRequestTranslator('organizerUsers.errors');
    if (!isUuid(userId)) {
      return NextResponse.json({ error: translate('invalidUser') }, { status: HTTP_BAD_REQUEST });
    }
    const caller = await assertOrganizerSession();
    const status = await findOrganizationActivationStatus(userId, caller.organizationId);
    if (!status) {
      return NextResponse.json({ error: translate('userNotFound') }, { status: HTTP_NOT_FOUND });
    }
    return NextResponse.json(status);
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(await serverMessage('errors.internal'), HTTP_INTERNAL_SERVER_ERROR, {
      error,
      context: 'organizer-user-activation-status',
    });
  }
}

export const GET = withFailedRequestLog(
  '/api/organizer/users/[userId]/activation-status',
  handleGet,
);

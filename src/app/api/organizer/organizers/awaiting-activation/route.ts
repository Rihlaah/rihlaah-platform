import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { findOrganizersAwaitingActivation } from '@/lib/services/auth/organizer-activation-service';
import { assertOrganizerSession, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

const HTTP_INTERNAL_SERVER_ERROR = 500;

// Which organizers of the caller's organization never signed in, so Mijn
// organisatie only offers "Activatiemail opnieuw sturen" for them.
async function handleGet() {
  try {
    const caller = await assertOrganizerSession();
    const organizerIds = await findOrganizersAwaitingActivation(caller.organizationId);
    return NextResponse.json({ organizerIds });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(await serverMessage('errors.internal'), HTTP_INTERNAL_SERVER_ERROR, {
      error,
      context: 'organizers-awaiting-activation',
    });
  }
}

export const GET = withFailedRequestLog('/api/organizer/organizers/awaiting-activation', handleGet);

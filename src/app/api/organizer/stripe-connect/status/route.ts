import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';
import { authenticatePaymentConnect } from '@/lib/services/organizer/payment-connect-auth';
import { refreshStripeConnectionStatus } from '@/lib/services/stripe/stripe-status-service';

import type { NextRequest } from 'next/server';

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_INTERNAL_SERVER_ERROR = 500;

// Connection status of the caller's own organization. Refreshes the stored
// charges_enabled / details_submitted flags from Stripe when they are old.
async function handleGet(req: NextRequest) {
  try {
    const { organizationId } = await authenticatePaymentConnect(req.headers);
    return NextResponse.json(await refreshStripeConnectionStatus(organizationId));
  } catch (error) {
    if (error instanceof OrganizerAuthError) {
      return apiError(await serverMessage('access.unauthorized'), HTTP_UNAUTHORIZED);
    }
    if (error instanceof OrganizerForbiddenError) {
      return apiError(await serverMessage('access.unauthorized'), HTTP_FORBIDDEN);
    }
    return apiError(await serverMessage('errors.internal'), HTTP_INTERNAL_SERVER_ERROR, {
      error,
      context: 'stripe-connect-status',
    });
  }
}

export const GET = withFailedRequestLog('/api/organizer/stripe-connect/status', handleGet);

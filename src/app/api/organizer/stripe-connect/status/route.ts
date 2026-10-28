import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';
import { refreshStripeConnectionStatus } from '@/lib/services/stripe/stripe-status-service';

import type { NextRequest } from 'next/server';

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_INTERNAL_SERVER_ERROR = 500;

// Connection status of the caller's own organization. Refreshes the stored
// charges_enabled / details_submitted flags from Stripe when they are old.
export async function GET(req: NextRequest) {
  try {
    const { organizationId } = await authenticateOrganizer(req.headers.get('authorization'));
    return NextResponse.json(await refreshStripeConnectionStatus(organizationId));
  } catch (error) {
    if (error instanceof OrganizerAuthError) {
      return apiError(API_ERRORS.UNAUTHORIZED, HTTP_UNAUTHORIZED);
    }
    if (error instanceof OrganizerForbiddenError) {
      return apiError(API_ERRORS.UNAUTHORIZED, HTTP_FORBIDDEN);
    }
    return apiError(API_ERRORS.INTERNAL, HTTP_INTERNAL_SERVER_ERROR, {
      error,
      context: 'stripe-connect-status',
    });
  }
}

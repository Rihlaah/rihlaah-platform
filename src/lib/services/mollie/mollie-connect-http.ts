import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { sendAlert } from '@/lib/monitoring/alert';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';
import { MollieTransientError, PaymentConfigError } from '@/lib/services/payments/types';

import { MollieConnectError } from './mollie-connect-errors';

import type { MollieConnectCaller } from './mollie-connect-service';
import type { NextRequest } from 'next/server';

// Shared plumbing of the bearer-authenticated Mollie connect routes: resolve
// the caller (the organization always comes from the session, never from the
// request), run the service, and map errors to safe responses.

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const HTTP_SERVICE_UNAVAILABLE = 503;

const MOLLIE_UNAVAILABLE_MESSAGE = 'Mollie is tijdelijk niet bereikbaar, probeer het later opnieuw';

function alertUnhandled(routeName: string, error: unknown): void {
  console.error(`[mollie-connect/${routeName}]`, error);
  void sendAlert({
    severity: 'P1',
    eventKey: `api.organizer.mollie-connect.${routeName}.unhandled`,
    title: `Unhandled error in Mollie connect route ${routeName}`,
    context: { errorName: error instanceof Error ? error.name : typeof error },
  });
}

export function mollieConnectErrorResponse(error: unknown, routeName: string): NextResponse {
  if (error instanceof OrganizerAuthError) {
    return apiError(API_ERRORS.UNAUTHORIZED, HTTP_UNAUTHORIZED);
  }
  if (error instanceof OrganizerForbiddenError) {
    return apiError(API_ERRORS.UNAUTHORIZED, HTTP_FORBIDDEN);
  }
  if (error instanceof MollieConnectError) {
    return NextResponse.json(
      { code: 'MOLLIE_CONNECT_REFUSED', error: error.message },
      { status: error.statusCode },
    );
  }
  if (error instanceof MollieTransientError) {
    return NextResponse.json(
      { error: MOLLIE_UNAVAILABLE_MESSAGE },
      { status: HTTP_SERVICE_UNAVAILABLE },
    );
  }
  alertUnhandled(routeName, error);
  const message = error instanceof PaymentConfigError ? API_ERRORS.CONFIG : API_ERRORS.INTERNAL;
  return apiError(message, HTTP_INTERNAL_SERVER_ERROR);
}

export async function handleMollieConnectRequest<T>(
  req: NextRequest,
  routeName: string,
  run: (caller: MollieConnectCaller) => Promise<T>,
): Promise<NextResponse> {
  try {
    const caller = await authenticateOrganizer(req.headers.get('authorization'));
    return NextResponse.json(await run(caller));
  } catch (error) {
    return mollieConnectErrorResponse(error, routeName);
  }
}

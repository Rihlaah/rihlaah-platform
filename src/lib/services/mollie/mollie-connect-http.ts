import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { sendAlert } from '@/lib/monitoring/alert';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';
import { authenticatePaymentConnect } from '@/lib/services/organizer/payment-connect-auth';
import { MollieTransientError, PaymentConfigError } from '@/lib/services/payments/types';

import { MollieConnectError } from './mollie-connect-errors';

import type { MollieConnectCaller } from './mollie-connect-service';
import type { NextRequest } from 'next/server';

// Shared plumbing of the bearer-authenticated Mollie connect routes: resolve
// the caller (an organizer of the requested organization), run the service, and map errors to safe responses.

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const HTTP_SERVICE_UNAVAILABLE = 503;

const MOLLIE_UNAVAILABLE_MESSAGE = 'Mollie is tijdelijk niet bereikbaar, probeer het later opnieuw';

function alertUnhandled(routeName: string, error: unknown): void {
  noteRouteError(error);
  console.error(`[mollie-connect/${routeName}]`, error);
  void sendAlert({
    severity: 'P1',
    eventKey: `api.organizer.mollie-connect.${routeName}.unhandled`,
    title: `Unhandled error in Mollie connect route ${routeName}`,
    context: { errorName: error instanceof Error ? error.name : typeof error },
  });
}

export async function mollieConnectErrorResponse(
  error: unknown,
  routeName: string,
): Promise<NextResponse> {
  if (error instanceof OrganizerAuthError) {
    return apiError(await serverMessage('access.unauthorized'), HTTP_UNAUTHORIZED);
  }
  if (error instanceof OrganizerForbiddenError) {
    return apiError(await serverMessage('access.unauthorized'), HTTP_FORBIDDEN);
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
  const message =
    error instanceof PaymentConfigError
      ? await serverMessage('errors.serverConfiguration')
      : await serverMessage('errors.internal');
  return apiError(message, HTTP_INTERNAL_SERVER_ERROR);
}

export async function handleMollieConnectRequest<T>(
  req: NextRequest,
  routeName: string,
  run: (caller: MollieConnectCaller) => Promise<T>,
): Promise<NextResponse> {
  try {
    const caller = await authenticatePaymentConnect(req.headers);
    return NextResponse.json(await run(caller));
  } catch (error) {
    return mollieConnectErrorResponse(error, routeName);
  }
}

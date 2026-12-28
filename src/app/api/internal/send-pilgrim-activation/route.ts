import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { sendAlert } from '@/lib/monitoring/alert';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { verifyAdminSecret } from '@/lib/services/internal/internal-auth';
import { sendPilgrimActivation } from '@/lib/services/internal/internal-pilgrim-activation-service';
import {
  InternalAuthError,
  InternalConfigError,
  InternalEmailError,
  InternalNotFoundError,
  InternalValidationError,
} from '@/lib/services/internal/internal-service-errors';

import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;

function reportIfUnhandled(
  response: NextResponse,
  bookingId: string | undefined,
  organizationId: string | undefined,
): NextResponse {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.internal.send-pilgrim-activation.unhandled',
      title: 'Unhandled error sending pilgrim activation emails',
      bookingId,
      organizationId,
      context: { status: response.status },
    });
  }
  return response;
}

function mapServiceError(error: unknown): NextResponse {
  noteRouteError(error);
  if (error instanceof InternalConfigError) {
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
  }
  if (error instanceof InternalAuthError) {
    return NextResponse.json({ error: 'Unauthorized: Invalid admin secret' }, { status: 401 });
  }
  if (error instanceof InternalValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof InternalNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof InternalEmailError) {
    console.error('[send-pilgrim-activation] email send failed:', error.details);
    return NextResponse.json({ error: 'Failed to send email' }, { status: 500 });
  }
  return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'send-pilgrim-activation' });
}

async function handlePost(request: NextRequest) {
  let bookingId: string | undefined;
  let organizationId: string | undefined;
  try {
    verifyAdminSecret(request.headers.get('x-admin-secret'));

    const body = await request.json();
    ({ bookingId, organizationId } = body);

    const result = await sendPilgrimActivation({
      bookingId: body.bookingId,
      organizationId: body.organizationId,
    });

    return NextResponse.json({
      success: true,
      activated: result.activated,
      skipped: result.skipped,
      // Card #819: neither sent nor skipped, so admin can say that these got no mail.
      accountPagesMissing: result.accountPagesMissing,
      // Card #826: per pilgrim, so that admin can say why there is no mail.
      pilgrims: result.pilgrims,
      message: `Activation emails sent: ${result.activated}, skipped: ${result.skipped}`,
    });
  } catch (error: unknown) {
    return reportIfUnhandled(mapServiceError(error), bookingId, organizationId);
  }
}

export const POST = withFailedRequestLog('/api/internal/send-pilgrim-activation', handlePost);

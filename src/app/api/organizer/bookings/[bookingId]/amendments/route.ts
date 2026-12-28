import { NextResponse } from 'next/server';

import { isAppDisabled } from '@/lib/auth/app-disabled';
import { appDisabledResponse } from '@/lib/auth/app-disabled-response';
import { apiError } from '@/lib/helpers/api-error';
import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { applyAmendment } from '@/lib/services/booking/amendment/amendment-apply';
import {
  AmendmentApplyRefusalError,
  AmendmentBackendUnreachableError,
  AmendmentConfigError,
  AmendmentLoginError,
} from '@/lib/services/booking/amendment/amendment-apply-errors';
import { amendmentApplyRequestSchema } from '@/lib/services/booking/amendment/amendment-apply-schema';
import { AmendmentRefusalError } from '@/lib/services/booking/amendment/amendment-errors';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';
import { uuidSchema } from '@/lib/validations/common.schema';

import type { NextRequest } from 'next/server';

const CONTEXT = 'organizer-amendment-apply';
const HTTP_BAD_GATEWAY = 502;
const HTTP_SERVER_ERROR = 500;

// The edge call runs refunds, payment link and mails; allow for it.
export const maxDuration = 60;

function alertFailure(eventKey: string, title: string, bookingId: string): void {
  void sendAlert({ severity: 'P2', eventKey, title, bookingId });
}

function mapRefusal(error: AmendmentApplyRefusalError): NextResponse {
  return NextResponse.json(
    { code: error.code, error: error.message, ...error.extra },
    { status: error.status },
  );
}

function mapOrganizerError(error: unknown): NextResponse | null {
  if (error instanceof OrganizerAuthError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof OrganizerForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof OrganizerNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  return null;
}

async function mapError(error: unknown, bookingId: string): Promise<NextResponse> {
  if (error instanceof AmendmentRefusalError) {
    return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
  }
  if (error instanceof AmendmentApplyRefusalError) {
    return mapRefusal(error);
  }
  const organizerResponse = mapOrganizerError(error);
  if (organizerResponse) {
    return organizerResponse;
  }
  return await mapInfrastructureError(error, bookingId);
}

async function mapInfrastructureError(error: unknown, bookingId: string): Promise<NextResponse> {
  if (error instanceof AmendmentConfigError) {
    console.error(`[${CONTEXT}] configuration error:`, error.message);
    return apiError(await serverMessage('errors.serverConfiguration'), HTTP_SERVER_ERROR);
  }
  if (error instanceof AmendmentBackendUnreachableError) {
    alertFailure('api.amendment.backend-unreachable', 'booking-amend unreachable', bookingId);
    return NextResponse.json(
      { error: await serverMessage('amendment.backendUnreachable') },
      { status: HTTP_BAD_GATEWAY },
    );
  }
  if (isAppDisabled(error)) {
    return appDisabledResponse();
  }
  if (error instanceof AmendmentLoginError) {
    alertFailure('api.amendment.login-failed', 'Amendment login creation failed', bookingId);
    return NextResponse.json(
      { error: await serverMessage('amendment.loginFailed') },
      { status: HTTP_SERVER_ERROR },
    );
  }
  alertFailure('api.amendment.unhandled', 'Unhandled error applying an amendment', bookingId);
  return apiError(await serverMessage('errors.internal'), HTTP_SERVER_ERROR, {
    error,
    context: CONTEXT,
  });
}

async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/**
 * Card #644 (platform half): applies a "Boeking wijzigen" request. Prices it again,
 * creates logins, records the audit row and calls the backend edge function booking-amend.
 * Answers the backend's JSON with its HTTP status.
 */
async function handlePost(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  const { bookingId } = await params;
  if (!uuidSchema.safeParse(bookingId).success) {
    return apiError(await serverMessage('errors.invalidRequestData'), 400);
  }
  const validation = await validateBodyInRequestLanguage(
    amendmentApplyRequestSchema,
    await readJson(req),
  );
  if (!validation.success) {
    return validation.response;
  }
  try {
    const organizer = await authenticateOrganizer(
      req.headers.get('authorization'),
      req.headers.get('x-organization-id'),
    );
    const result = await applyAmendment({
      bookingId,
      organizationId: organizer.organizationId,
      actorAuthUserId: organizer.userId,
      request: validation.data,
    });
    return NextResponse.json(result.body, { status: result.status });
  } catch (error: unknown) {
    return mapError(error, bookingId);
  }
}

export const POST = withFailedRequestLog(
  '/api/organizer/bookings/[bookingId]/amendments',
  handlePost,
);

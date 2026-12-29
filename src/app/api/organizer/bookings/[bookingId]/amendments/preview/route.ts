import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { AmendmentRefusalError } from '@/lib/services/booking/amendment/amendment-errors';
import { previewAmendment } from '@/lib/services/booking/amendment/amendment-preview';
import { amendmentRequestSchema } from '@/lib/services/booking/amendment/amendment-request.schema';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';
import { uuidSchema } from '@/lib/validations/common.schema';

import type { NextRequest } from 'next/server';

const CONTEXT = 'organizer-amendment-preview';

async function mapError(error: unknown): Promise<NextResponse> {
  if (error instanceof AmendmentRefusalError) {
    return NextResponse.json({ code: error.code, error: error.message }, { status: error.status });
  }
  if (error instanceof OrganizerAuthError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof OrganizerForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof OrganizerNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  console.error(`[${CONTEXT}] unexpected error:`, error);
  return apiError(await serverMessage('errors.internal'), 500, { error, context: CONTEXT });
}

async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/**
 * Card #645: prices a "Boeking wijzigen" request without changing anything.
 * Body = the wizard's amendment request (same schema as the apply route).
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
    amendmentRequestSchema,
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
    const preview = await previewAmendment({
      bookingId,
      organizationId: organizer.organizationId,
      request: validation.data,
    });
    return NextResponse.json(preview);
  } catch (error: unknown) {
    return mapError(error);
  }
}

export const POST = withFailedRequestLog(
  '/api/organizer/bookings/[bookingId]/amendments/preview',
  handlePost,
);

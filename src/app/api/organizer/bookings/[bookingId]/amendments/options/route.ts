import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { AmendmentRefusalError } from '@/lib/services/booking/amendment/amendment-errors';
import { loadAmendmentOptions } from '@/lib/services/booking/amendment/amendment-options';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';
import { uuidSchema } from '@/lib/validations/common.schema';

import type { NextRequest } from 'next/server';

const CONTEXT = 'organizer-amendment-options';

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

function readTripId(req: NextRequest): { valid: boolean; tripId: string | null } {
  const raw = req.nextUrl.searchParams.get('trip_id');
  if (!raw) {
    return { valid: true, tripId: null };
  }
  return { valid: uuidSchema.safeParse(raw).success, tripId: raw };
}

/**
 * Card #646: the data the "Boeking wijzigen" wizard builds its steps from
 * (persons, extras, trips, and the room types / extras / person types of the
 * current trip or of `?trip_id=`). Read-only.
 */
async function handleGet(req: NextRequest, { params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  const { valid, tripId } = readTripId(req);
  if (!uuidSchema.safeParse(bookingId).success || !valid) {
    return apiError(await serverMessage('errors.invalidRequestData'), 400);
  }
  try {
    const organizer = await authenticateOrganizer(
      req.headers.get('authorization'),
      req.headers.get('x-organization-id'),
    );
    const options = await loadAmendmentOptions({
      bookingId,
      organizationId: organizer.organizationId,
      tripId,
    });
    return NextResponse.json(options);
  } catch (error: unknown) {
    return mapError(error);
  }
}

export const GET = withFailedRequestLog(
  '/api/organizer/bookings/[bookingId]/amendments/options',
  handleGet,
);

import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { raisePartialRoomAlertsIfNeeded } from '@/lib/services/booking/partial-room-alert-service';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { uuidSchema } from '@/lib/validations/common.schema';

import type { NextRequest } from 'next/server';

const CONTEXT = 'organizer-partial-room-check';

async function assertOwnBooking(bookingId: string, organizationId: string): Promise<void> {
  const { data } = await getSupabaseAdmin()
    .from('bookings')
    .select('id')
    .eq('id', bookingId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (!data) {
    throw new OrganizerNotFoundError('Booking not found or access denied');
  }
}

async function mapError(error: unknown): Promise<NextResponse> {
  if (error instanceof OrganizerAuthError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof OrganizerForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof OrganizerNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  return apiError(await serverMessage('errors.internal'), 500, { error, context: CONTEXT });
}

/**
 * Card #804: called after the organiser assigned or changed a hotel upgrade on the booking page
 * (the assignment itself is saved from the browser).
 */
async function handlePost(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  const { bookingId } = await params;
  if (!uuidSchema.safeParse(bookingId).success) {
    return apiError(await serverMessage('errors.invalidRequestData'), 400);
  }
  try {
    const organizer = await authenticateOrganizer(
      req.headers.get('authorization'),
      req.headers.get('x-organization-id'),
    );
    await assertOwnBooking(bookingId, organizer.organizationId);
    await raisePartialRoomAlertsIfNeeded(bookingId);
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    return mapError(error);
  }
}

export const POST = withFailedRequestLog(
  '/api/organizer/bookings/[bookingId]/partial-room-check',
  handlePost,
);

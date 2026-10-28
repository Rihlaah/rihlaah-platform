import { NextResponse } from 'next/server';

import { TRIP_ARCHIVED_REFUSAL, tripHasBookingsRefusal } from '@/lib/services/trip/trip-refusals';

const HTTP_CONFLICT = 409;

/** 409 `{ code: 'TRIP_ARCHIVED', error }` (DECISIONS §B). */
export function tripArchivedResponse(): NextResponse {
  return NextResponse.json(TRIP_ARCHIVED_REFUSAL, { status: HTTP_CONFLICT });
}

/** 409 `{ code: 'TRIP_HAS_BOOKINGS', error, booking_count }` (DECISIONS §B). */
export function tripHasBookingsResponse(bookingCount: number): NextResponse {
  return NextResponse.json(
    { ...tripHasBookingsRefusal(bookingCount), booking_count: bookingCount },
    { status: HTTP_CONFLICT },
  );
}

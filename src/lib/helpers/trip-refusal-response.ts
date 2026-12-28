import { NextResponse } from 'next/server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import {
  localizeRefusal,
  TRIP_ARCHIVED_REFUSAL,
  tripHasBookingsRefusal,
} from '@/lib/services/trip/trip-refusals';

const HTTP_CONFLICT = 409;

/** 409 `{ code: 'TRIP_ARCHIVED', error }` in the language of the request (DECISIONS §B). */
export async function tripArchivedResponse(): Promise<NextResponse> {
  const translate = await getRequestTranslator('trips.refusals');
  return NextResponse.json(localizeRefusal(TRIP_ARCHIVED_REFUSAL, translate), {
    status: HTTP_CONFLICT,
  });
}

/** 409 `{ code: 'TRIP_HAS_BOOKINGS', error, booking_count }` in the language of the request (DECISIONS §B). */
export async function tripHasBookingsResponse(bookingCount: number): Promise<NextResponse> {
  const translate = await getRequestTranslator('trips.refusals');
  return NextResponse.json(
    { ...tripHasBookingsRefusal(bookingCount, translate), booking_count: bookingCount },
    { status: HTTP_CONFLICT },
  );
}

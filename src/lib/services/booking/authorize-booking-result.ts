import { cookies } from 'next/headers';

import { hasBookingResultAccess } from './booking-result-access';
import { BOOKING_RESULT_COOKIE } from './booking-result-cookie';

import type { BookingResultSubject } from './booking-result-access';

// What the result pages (/booking/success, /booking/cancel) read from the URL
// next to booking_id.
export interface BookingResultQuery {
  sessionId?: string;
  token?: string;
  paymentId?: string;
}

// Returns the loaded booking only when the request proves it belongs to the
// caller; every other case reads exactly like an unknown booking (card #396).
export async function authorizeBookingResult<T extends { booking: BookingResultSubject }>(
  data: T | null,
  query: BookingResultQuery,
): Promise<T | null> {
  if (!data) {
    return null;
  }
  const cookie = (await cookies()).get(BOOKING_RESULT_COOKIE)?.value;
  const allowed = await hasBookingResultAccess(data.booking, { ...query, cookie });
  return allowed ? data : null;
}

// React's cache() dedupes on primitive arguments only, so the pages pass the
// proof query as one string.
export function serializeBookingResultQuery(query: BookingResultQuery): string {
  return JSON.stringify(query);
}

export function parseBookingResultQuery(serialized: string): BookingResultQuery {
  return JSON.parse(serialized) as BookingResultQuery;
}

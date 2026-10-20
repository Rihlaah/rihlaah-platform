import { createHmac, timingSafeEqual } from 'node:crypto';

// Cash bookings never visit a payment processor, so their result page has no
// session id or token to show. The create route instead hands the booker's
// browser a signed cookie naming the booking it just created (card #396).

export const BOOKING_RESULT_COOKIE = 'booking_result_proof';
const SECONDS_PER_DAY = 86_400;
export const BOOKING_RESULT_COOKIE_MAX_AGE_SECONDS = SECONDS_PER_DAY;

function signBookingId(bookingId: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    throw new Error('Missing signing secret for the booking result cookie');
  }
  return createHmac('sha256', `booking-result:${secret}`).update(bookingId).digest('hex');
}

export function buildBookingResultCookieValue(bookingId: string): string {
  return `${bookingId}.${signBookingId(bookingId)}`;
}

export function isBookingResultCookieValid(bookingId: string, cookieValue: string): boolean {
  const expected = Buffer.from(buildBookingResultCookieValue(bookingId));
  const actual = Buffer.from(cookieValue);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

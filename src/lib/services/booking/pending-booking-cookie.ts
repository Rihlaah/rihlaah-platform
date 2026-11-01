import { createHmac, timingSafeEqual } from 'node:crypto';

// Device-bound memory of the booking this browser just created (card #452,
// PLAT-129/137): back from Stripe, the booking page offers to finish it
// instead of starting a duplicate. Signed so a hand-made cookie cannot name
// someone else's booking; never keyed on an e-mail address.

export const PENDING_BOOKING_COOKIE = 'pending_booking';
const SECONDS_PER_DAY = 86_400;
const MILLISECONDS_PER_SECOND = 1000;
export const PENDING_BOOKING_COOKIE_MAX_AGE_SECONDS = SECONDS_PER_DAY;
// bookingId.tripId.createdAt.signature
const COOKIE_PART_COUNT = 4;

export interface PendingBookingReference {
  bookingId: string;
  tripId: string;
  createdAt: number;
}

function sign(payload: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    throw new Error('Missing signing secret for the pending booking cookie');
  }
  return createHmac('sha256', `pending-booking:${secret}`).update(payload).digest('hex');
}

function payloadOf(reference: PendingBookingReference): string {
  return `${reference.bookingId}.${reference.tripId}.${reference.createdAt}`;
}

export function buildPendingBookingCookieValue(reference: PendingBookingReference): string {
  const payload = payloadOf(reference);
  return `${payload}.${sign(payload)}`;
}

function hasValidSignature(payload: string, signature: string): boolean {
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function isFresh(createdAt: number, now: number): boolean {
  const ageMs = now - createdAt;
  return ageMs >= 0 && ageMs <= PENDING_BOOKING_COOKIE_MAX_AGE_SECONDS * MILLISECONDS_PER_SECOND;
}

export function parsePendingBookingCookie(
  value: string | undefined,
  now: number = Date.now(),
): PendingBookingReference | null {
  const parts = (value ?? '').split('.');
  if (parts.length !== COOKIE_PART_COUNT) {
    return null;
  }
  const [bookingId, tripId, createdAtText, signature] = parts;
  const createdAt = Number(createdAtText);
  const payload = `${bookingId}.${tripId}.${createdAtText}`;
  if (!hasValidSignature(payload, signature) || !isFresh(createdAt, now)) {
    return null;
  }
  return { bookingId, tripId, createdAt };
}

import { BookingUpstreamError, type LocalizedMessage } from '@/lib/services/booking/booking-errors';

// UC-CHAOS-011/013: Stripe could not answer now (timeout, no connection, 429,
// 5xx). The checkout answers 503 with the Dutch try-again sentence; any
// other error stays as it is.

const TOO_MANY_REQUESTS = 429;
const FIRST_SERVER_ERROR = 500;
const CONNECTION_ERROR_TYPES = ['StripeConnectionError'];
const CONNECTION_ERROR_NAMES = ['TimeoutError', 'AbortError'];

interface StripeErrorLike {
  statusCode?: number;
  type?: string;
  name?: string;
}

export function isTransientStripeError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const { statusCode, type, name } = error as StripeErrorLike;
  if (typeof statusCode === 'number') {
    return statusCode === TOO_MANY_REQUESTS || statusCode >= FIRST_SERVER_ERROR;
  }
  return CONNECTION_ERROR_TYPES.includes(type ?? '') || CONNECTION_ERROR_NAMES.includes(name ?? '');
}

// The mapper shows this message to the booker (UC-CHAOS-011 asserts it names
// the payment and the retry); the Stripe detail only goes to the log.
const STRIPE_UNAVAILABLE_MESSAGE: LocalizedMessage = {
  key: 'public.apiMessages.stripeUnavailable',
};

export function toStripeUpstreamError(error: unknown): unknown {
  if (!isTransientStripeError(error)) {
    return error;
  }
  const detail = error instanceof Error ? error.message : String(error);
  console.warn('[booking/checkout] Stripe unavailable at checkout', { detail });
  return new BookingUpstreamError(STRIPE_UNAVAILABLE_MESSAGE);
}

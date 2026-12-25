import { isApiErrorCode } from '@/lib/helpers/api-error';

import { BookingRefusalError } from '../booking-errors';

import type { ApiErrorCode } from '@/lib/helpers/api-error';

// Card #297 (#447/#449): rpc_create_booking_with_pilgrims RAISEs a code as
// its message. Discount codes (legacy and §C.3 names) become the DISCOUNT_*
// refusals (409, no P1 alert); any other code from the API_ERROR_CODES table
// passes through unchanged; everything else stays an internal error.

const RPC_DISCOUNT_REFUSALS: Record<string, ApiErrorCode> = {
  DISCOUNT_NOT_FOUND: 'DISCOUNT_INVALID',
  DISCOUNT_INACTIVE: 'DISCOUNT_INVALID',
  DISCOUNT_INVALID: 'DISCOUNT_INVALID',
  DISCOUNT_EXPIRED: 'DISCOUNT_EXPIRED',
  DISCOUNT_LIMIT_REACHED: 'DISCOUNT_EXHAUSTED',
  DISCOUNT_EXHAUSTED: 'DISCOUNT_EXHAUSTED',
};

// Card #563: the database refuses a departed trip itself (TRIP_DEPARTED), so
// a request that slips past the platform guard still gets the usual refusal.
// Card #766: so does a booking on a Hajj trip.
const RPC_TRIP_REFUSALS: Record<string, ApiErrorCode> = {
  TRIP_DEPARTED: 'TRIP_NOT_BOOKABLE',
  HAJJ_TRIP_NOT_BOOKABLE: 'TRIP_NOT_BOOKABLE',
};

export interface RpcRefusalContext {
  undiscountedTotalCents: number;
  discountCode: string | null;
}

function leadingCode(message: string): string {
  return /^[A-Z][A-Z_]+/.exec(message.trim())?.[0] ?? '';
}

export function refusalFromRpcMessage(
  message: string | null | undefined,
  context: RpcRefusalContext,
): BookingRefusalError | null {
  const code = leadingCode(message ?? '');
  const discountRefusal = RPC_DISCOUNT_REFUSALS[code];
  if (discountRefusal) {
    return new BookingRefusalError(discountRefusal, {
      new_total_cents: context.undiscountedTotalCents,
      discount_code: context.discountCode,
    });
  }
  const tripRefusal = RPC_TRIP_REFUSALS[code];
  if (tripRefusal) {
    return new BookingRefusalError(tripRefusal);
  }
  return isApiErrorCode(code) ? new BookingRefusalError(code) : null;
}

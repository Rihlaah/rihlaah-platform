import type { AmendmentRequest } from './amendment-request.schema';
import type { AmendmentBooking, AmendmentChanges, TripOffer } from './amendment-types';

/** Everything the pricing steps read, resolved once. */
export interface PricingContext {
  booking: AmendmentBooking;
  request: AmendmentRequest;
  currentTrip: TripOffer;
  /** The trip the booking is on after the change (target or current). */
  offer: TripOffer;
  tripChanged: boolean;
  discountAppliesToTargetTrip: boolean;
}

export const NEW_PERSON_KEY_PREFIX = 'new:';

export function newPersonKey(clientRef: string): string {
  return `${NEW_PERSON_KEY_PREFIX}${clientRef}`;
}

/** Key of a person reference: booking_pilgrim_id as is, client_ref prefixed. */
export function personKeyOf(ref: {
  booking_pilgrim_id?: string | null;
  client_ref?: string | null;
}): string | null {
  if (ref.booking_pilgrim_id) {
    return ref.booking_pilgrim_id;
  }
  return ref.client_ref ? newPersonKey(ref.client_ref) : null;
}

function movesToOtherTrip(booking: AmendmentBooking, changes: AmendmentChanges): boolean {
  const targetId = changes.request.trip_change?.to_trip_id;
  return Boolean(targetId && targetId !== booking.tripId && changes.targetTrip);
}

export function buildPricingContext(
  booking: AmendmentBooking,
  changes: AmendmentChanges,
): PricingContext {
  const tripChanged = movesToOtherTrip(booking, changes);
  return {
    booking,
    request: changes.request,
    currentTrip: changes.currentTrip,
    offer: tripChanged && changes.targetTrip ? changes.targetTrip : changes.currentTrip,
    tripChanged,
    discountAppliesToTargetTrip: changes.discountAppliesToTargetTrip,
  };
}

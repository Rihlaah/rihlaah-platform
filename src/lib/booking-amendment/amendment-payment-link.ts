import { hasTripDeparted } from '@/lib/helpers/trip-departure';

import { activeOffer, type WizardContext } from './amendment-wizard-persons';

import type { WizardState } from './amendment-wizard-state';

/**
 * Card #814: checkout refuses a pending booking of a departed trip, so a
 * payment link for it cannot be paid. The trip is the one after the change.
 */
export function isPaymentLinkUnpayable(
  state: WizardState,
  context: WizardContext,
  now?: Date,
): boolean {
  const { offer_trip: trip } = activeOffer(state, context);
  return context.base.booking_status === 'pending' && hasTripDeparted(trip.start_date, now);
}

import 'server-only';

import {
  findResultBooking,
  findResultTrip,
  type SiteResultBookingRow,
} from '@/lib/repositories/sites/site-booking-repository';
import { fetchBookingBalance } from '@/lib/services/booking/booking-balance-service';
import { hasBookingResultAccess } from '@/lib/services/booking/booking-result-access';
import {
  type BookingResultState,
  resolveBookingResultState,
} from '@/lib/services/booking/booking-result-state';
import { fetchTravelerCount } from '@/lib/services/booking/booking-traveler-count';
import { claimPurchaseEventIfDue } from '@/lib/services/booking/purchase-event-claim';
import { summarizeBalanceOrUnpaid } from '@/lib/utils/booking-balance-summary';
import { isUuid } from '@/lib/utils/uuid';

import { sendCashConfirmation } from './site-cash-confirmation';
import { centsOf, nullableCentsOf } from './site-money';

import type { SiteResultQuery } from '@/lib/validations/sites-v1.schema';
import type { siteResultResponseSchema } from '@/lib/validations/sites-v1-response.schema';
import type { z } from 'zod';

// Card #756: GET /bookings/{id}/result, the success and cancel pages of a
// client site. Only a booking of the key's organization, and only with one of
// the proofs the result pages accept (the result_proof of POST /bookings
// stands in for the cookie). The state comes from the stored booking only.
// Side effects of the success page: the purchase event is claimed exactly
// once (purchase_event_due), and a cash booking's confirmation is mailed
// when that claim succeeds, so a reload never mails twice.

type SiteResult = z.input<typeof siteResultResponseSchema>;

export interface SiteResultInput {
  bookingId: string;
  organizationId: string;
  query: SiteResultQuery;
}

async function findProvenBooking(input: SiteResultInput): Promise<SiteResultBookingRow | null> {
  if (!isUuid(input.bookingId)) {
    return null;
  }
  const booking = await findResultBooking(input);
  const proof = {
    cookie: input.query.proof,
    sessionId: input.query.session_id,
    token: input.query.token,
    paymentId: input.query.payment_id,
  };
  return booking && (await hasBookingResultAccess(booking, proof)) ? booking : null;
}

async function claimResultSideEffects(booking: SiteResultBookingRow, state: BookingResultState) {
  const purchaseEventDue = await claimPurchaseEventIfDue(booking.id, state);
  if (purchaseEventDue && state === 'cash_received') {
    await sendCashConfirmation({ bookingId: booking.id, organizationId: booking.organization_id });
  }
  return purchaseEventDue;
}

async function toResultBooking(booking: SiteResultBookingRow) {
  const total = Number(booking.total_amount ?? 0);
  const [travelersCount, balance] = await Promise.all([
    fetchTravelerCount(booking.id, booking.pilgrims_count ?? 0),
    fetchBookingBalance(booking.id),
  ]);
  const summary = summarizeBalanceOrUnpaid(balance, total);
  return {
    id: booking.id,
    booking_number: booking.booking_number,
    booking_status: booking.booking_status,
    payment_status: booking.payment_status,
    payment_method: booking.payment_method,
    payment_provider: booking.payment_provider,
    travelers_count: travelersCount,
    total_cents: centsOf(total),
    deposit_cents: nullableCentsOf(booking.deposit_amount),
    paid_cents: centsOf(summary.paid),
    open_cents: centsOf(summary.outstanding),
  };
}

export async function loadSiteBookingResult(input: SiteResultInput): Promise<SiteResult | null> {
  const booking = await findProvenBooking(input);
  const trip = booking
    ? await findResultTrip({ tripId: booking.trip_id, organizationId: input.organizationId })
    : null;
  if (!booking || !trip) {
    return null;
  }
  const state = resolveBookingResultState(booking);
  return {
    state,
    purchase_event_due: await claimResultSideEffects(booking, state),
    booking: await toResultBooking(booking),
    trip: {
      name: trip.trip_name,
      slug: trip.slug,
      start_date: trip.start_date,
      end_date: trip.end_date,
    },
  };
}

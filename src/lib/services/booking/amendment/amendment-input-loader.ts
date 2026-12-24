import { upgradeOffersOf } from '@/lib/booking-amendment/upgrade-rules';
import { isTripArchived } from '@/lib/helpers/trip-archive';
import { hasTripDeparted } from '@/lib/helpers/trip-departure';

import { fetchAssignedHotels } from './amendment-assigned-hotels';
import {
  discountAppliesToTrip,
  fetchAssignedPilgrimIds,
  fetchBookingPersons,
  fetchDiscountCodeRow,
  fetchOrganizationBooking,
  fetchPersonExtraRows,
} from './amendment-booking-loader';
import { parsePersonExtras, toAmendmentBooking } from './amendment-booking-parser';
import {
  AmendmentDataError,
  type AmendmentRefusalCode,
  AmendmentRefusalError,
} from './amendment-errors';
import { fetchOrganizationTrip, loadTripOffer, type TripRow } from './amendment-trip-loader';

import type { AmendmentRequest } from './amendment-request.schema';
import type { AmendmentBooking, AmendmentChanges } from './amendment-types';

export interface AmendmentTarget {
  bookingId: string;
  organizationId: string;
  request: AmendmentRequest;
}

export interface LoadedAmendment {
  booking: AmendmentBooking;
  changes: AmendmentChanges;
}

const CURRENT_TRIP_REFUSALS = { departed: 'TRIP_DEPARTED', archived: 'TRIP_ARCHIVED' } as const;
const TARGET_TRIP_REFUSALS = {
  departed: 'TARGET_TRIP_DEPARTED',
  archived: 'TARGET_TRIP_ARCHIVED',
} as const;

function assertTripOpen(
  trip: TripRow,
  codes: { departed: AmendmentRefusalCode; archived: AmendmentRefusalCode },
): void {
  if (isTripArchived(trip)) {
    throw new AmendmentRefusalError(codes.archived);
  }
  if (hasTripDeparted(trip.start_date)) {
    throw new AmendmentRefusalError(codes.departed);
  }
}

function assertBookingAmendable(row: Record<string, unknown>, request: AmendmentRequest): void {
  if (row.booking_status === 'cancelled') {
    throw new AmendmentRefusalError('BOOKING_CANCELLED');
  }
  if (Number(row.version) !== request.expected_version) {
    throw new AmendmentRefusalError('VERSION_MISMATCH');
  }
}

async function loadCurrentTrip(row: Record<string, unknown>, organizationId: string) {
  const trip = await fetchOrganizationTrip(String(row.trip_id), organizationId);
  if (!trip) {
    throw new AmendmentDataError('booking trip not found');
  }
  assertTripOpen(trip, CURRENT_TRIP_REFUSALS);
  return trip;
}

async function loadTargetTrip(target: AmendmentTarget, currentTripId: string) {
  const targetId = target.request.trip_change?.to_trip_id;
  if (!targetId || targetId === currentTripId) {
    return null;
  }
  const trip = await fetchOrganizationTrip(targetId, target.organizationId);
  if (!trip) {
    throw new AmendmentRefusalError('TRIP_OTHER_ORGANIZATION');
  }
  assertTripOpen(trip, TARGET_TRIP_REFUSALS);
  return trip;
}

/**
 * Reads everything the pricer needs and refuses a booking that may not be
 * amended (cancelled, departed or archived trip, stale version). The database
 * re-checks all of it in rpc_apply_booking_amendment.
 */
export async function loadAmendmentInput(target: AmendmentTarget): Promise<LoadedAmendment> {
  const row = await fetchOrganizationBooking(target.bookingId, target.organizationId);
  assertBookingAmendable(row, target.request);
  const currentTripRow = await loadCurrentTrip(row, target.organizationId);
  const targetTripRow = await loadTargetTrip(target, currentTripRow.id);
  const [currentTrip, targetTrip, persons, extraRows, codeRow] = await Promise.all([
    loadTripOffer(currentTripRow),
    targetTripRow ? loadTripOffer(targetTripRow) : Promise.resolve(null),
    fetchBookingPersons(target.bookingId),
    fetchPersonExtraRows(target.bookingId),
    fetchDiscountCodeRow(row.discount_code_id),
  ]);
  const pilgrimIds = persons.map((person) => person.pilgrim_id).filter((id): id is string => !!id);
  const [assignedPilgrimIds, appliesToTarget] = await Promise.all([
    fetchAssignedPilgrimIds(pilgrimIds, currentTripRow.id),
    targetTripRow ? discountAppliesToTrip(codeRow, targetTripRow.id) : Promise.resolve(true),
  ]);
  const booking = toAmendmentBooking({
    booking: row,
    persons,
    personExtras: parsePersonExtras(extraRows),
    currentTrip,
    discountCode: codeRow?.code ?? null,
    assignedPilgrimIds,
  });
  if (upgradeOffersOf(currentTrip.extras).length > 0) {
    booking.assignedHotels = await fetchAssignedHotels(pilgrimIds);
  }
  return {
    booking,
    changes: {
      request: target.request,
      currentTrip,
      targetTrip,
      discountAppliesToTargetTrip: appliesToTarget,
    },
  };
}

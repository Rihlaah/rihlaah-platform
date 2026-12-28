import { hasTripDeparted } from '@/lib/helpers/trip-departure';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { isHajjTrip } from '@/lib/utils/trip-type';

import { resolvePaymentProviders } from '../booking-cancel-view-model';
import { BookingRefusalError } from '../booking-errors';

import type { RoomTypeCount } from '../booking-types';
import type { BookingSettings, TripBookingSettings } from './booking-settings';
import type { ProcessorOrganization } from '@/lib/services/payments/resolve-processor';
import type { PaymentProviders } from '@/lib/utils/payment-provider-enablement';

// Card #297 (#448, PLAT-325/220): what the server checks about a public
// booking request before anything is written — the same flags the booking
// page reads (PublicBookingPage.tsx) and the currency it always books in.
// Card #563 (PLAT-034): a trip that departs today or departed earlier is
// closed too, whatever the organizer's switches say. Card #766: a Hajj trip is
// never bookable.

export interface TripBookability {
  enable_booking_url: boolean | null;
  trip_is_bookable: boolean | null;
  is_sold_out: boolean | null;
  start_date?: string | null;
  type?: string | null;
}

export interface BookabilityContext {
  trip: TripBookability | null;
  configuredProviders: PaymentProviders;
  organization: ProcessorOrganization | null;
}

const BOOKING_CURRENCY = 'eur';

const ORGANIZATION_PROCESSOR_COLUMNS =
  'payment_processor, stripe_account_id, stripe_charges_enabled, mollie_profile_id, mollie_can_receive_payments, mollie_methods';

export function assertCurrencyIsEuro(currency: string | null | undefined): void {
  if (currency !== undefined && currency !== null && currency.toLowerCase() !== BOOKING_CURRENCY) {
    throw new BookingRefusalError('INVALID_CURRENCY');
  }
}

export function assertTripBookable(trip: TripBookability | null, now: Date = new Date()): void {
  if (
    !trip?.enable_booking_url ||
    !trip.trip_is_bookable ||
    isHajjTrip(trip) ||
    hasTripDeparted(trip.start_date, now)
  ) {
    throw new BookingRefusalError('TRIP_NOT_BOOKABLE');
  }
  if (trip.is_sold_out) {
    throw new BookingRefusalError('TRIP_SOLD_OUT');
  }
}

export function assertRoomsBookable(rooms: Iterable<RoomTypeCount>): void {
  for (const room of rooms) {
    // Card #802: room types and prices come from standard hotels only.
    if (room.is_bookable === false || room.trip_accommodations?.upgrade_of_id) {
      throw new BookingRefusalError('ROOM_NOT_BOOKABLE');
    }
  }
}

async function fetchTripStartDate(tripId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('trips')
    .select('start_date')
    .eq('id', tripId)
    .maybeSingle();
  return (data as { start_date: string | null } | null)?.start_date ?? null;
}

// Card #563: paying a pending booking (checkout, payment-method switch) is
// refused once its trip has departed, like creating one.
export async function assertTripNotDeparted(tripId: string, now: Date = new Date()): Promise<void> {
  if (hasTripDeparted(await fetchTripStartDate(tripId), now)) {
    throw new BookingRefusalError('TRIP_NOT_BOOKABLE');
  }
}

/** The columns of the trip itself that decide whether it is bookable. */
type BookableTripColumns = Pick<TripBookability, 'start_date' | 'type'>;

function toTripBookability(
  tripSettings: TripBookingSettings | null,
  trip: BookableTripColumns,
): TripBookability | null {
  if (!tripSettings) {
    return null;
  }
  return {
    enable_booking_url: tripSettings.enable_booking_url,
    trip_is_bookable: tripSettings.trip_is_bookable,
    is_sold_out: tripSettings.is_sold_out,
    start_date: trip.start_date ?? null,
    type: trip.type ?? null,
  };
}

export async function fetchOrganizationProcessor(
  organizationId: string,
): Promise<ProcessorOrganization | null> {
  const { data } = await getSupabaseAdmin()
    .from('organizations')
    .select(ORGANIZATION_PROCESSOR_COLUMNS)
    .eq('id', organizationId)
    .maybeSingle();
  return (data as ProcessorOrganization | null) ?? null;
}

// Load-gate PR 8 (P3.2): built from the request's settings rows (read once in
// booking-settings.ts) and the verified trip's start date and type; no reads of its own.
export function buildBookabilityContext(input: {
  settings: BookingSettings;
  trip: BookableTripColumns;
  organization: ProcessorOrganization | null;
}): BookabilityContext {
  return {
    trip: toTripBookability(input.settings.trip, input.trip),
    configuredProviders: resolvePaymentProviders(
      input.settings.trip?.payment_providers ?? null,
      input.settings.organization?.payment_providers_default ?? null,
    ) as PaymentProviders,
    organization: input.organization,
  };
}

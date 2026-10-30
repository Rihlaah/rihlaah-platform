import { hasTripDeparted } from '@/lib/helpers/trip-departure';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { resolvePaymentProviders } from '../booking-cancel-view-model';
import { BookingRefusalError } from '../booking-errors';

import type { RoomTypeCount } from '../booking-types';
import type { ProcessorOrganization } from '@/lib/services/payments/resolve-processor';
import type { PaymentProviders } from '@/lib/utils/payment-provider-enablement';

// Card #297 (#448, PLAT-325/220): what the server checks about a public
// booking request before anything is written — the same flags the booking
// page reads (PublicBookingPage.tsx) and the currency it always books in.
// Card #563 (PLAT-034): a trip that departs today or departed earlier is
// closed too, whatever the organizer's switches say.

export interface TripBookability {
  enable_booking_url: boolean | null;
  trip_is_bookable: boolean | null;
  is_sold_out: boolean | null;
  start_date?: string | null;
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
    if (room.is_bookable === false) {
      throw new BookingRefusalError('ROOM_NOT_BOOKABLE');
    }
  }
}

async function fetchTripSettings(tripId: string) {
  const { data } = await getSupabaseAdmin()
    .from('trip_booking_settings')
    .select('enable_booking_url, trip_is_bookable, is_sold_out, payment_providers')
    .eq('trip_id', tripId)
    .maybeSingle();
  return data as (TripBookability & { payment_providers: PaymentProviders | null }) | null;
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

function withStartDate(
  tripSettings: (TripBookability & { payment_providers: PaymentProviders | null }) | null,
  startDate: string | null,
): TripBookability | null {
  return tripSettings ? { ...tripSettings, start_date: startDate } : null;
}

async function fetchOrganizationProviders(organizationId: string) {
  const { data } = await getSupabaseAdmin()
    .from('organization_booking_settings')
    .select('payment_providers_default')
    .eq('organization_id', organizationId)
    .maybeSingle();
  return (data as { payment_providers_default: PaymentProviders | null } | null)
    ?.payment_providers_default;
}

async function fetchOrganizationProcessor(organizationId: string) {
  const { data } = await getSupabaseAdmin()
    .from('organizations')
    .select(ORGANIZATION_PROCESSOR_COLUMNS)
    .eq('id', organizationId)
    .maybeSingle();
  return (data as ProcessorOrganization | null) ?? null;
}

export async function fetchBookabilityContext(input: {
  organizationId: string;
  tripId: string;
}): Promise<BookabilityContext> {
  const [tripSettings, startDate, organizationProviders, organization] = await Promise.all([
    fetchTripSettings(input.tripId),
    fetchTripStartDate(input.tripId),
    fetchOrganizationProviders(input.organizationId),
    fetchOrganizationProcessor(input.organizationId),
  ]);
  return {
    trip: withStartDate(tripSettings, startDate),
    configuredProviders: resolvePaymentProviders(
      tripSettings?.payment_providers ?? null,
      organizationProviders ?? null,
    ) as PaymentProviders,
    organization,
  };
}

import { hasTripDeparted } from '@/lib/helpers/trip-departure';
import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { isHajjTrip } from '@/lib/utils/trip-type';

import { callCreateBookingRpc } from './booking-rpc-caller';
import { createCashBookingAlert } from './cash-alert-creator';
import { enrichExtrasPricing } from './extras-pricing-enricher';
import { isMainBookerValid, transformMainBooker } from './main-booker-transformer';
import { isCashPayment, normalizePaymentMethod } from './payment-normalizer';
import { calculatePilgrimsCount } from './pilgrims-counter';
import { enrichRoomPricing } from './room-pricing-enricher';
import { fetchTripForBooking } from './trip-validator';

interface BookingCreationInput {
  tripId: string;
  organizationId: string;
  mainBooker: Record<string, unknown>;
  travelers: Record<string, number> | null;
  roomSelection: unknown[];
  extrasSelection: unknown[] | null;
  calculatedAmounts: unknown;
  paymentMethod: string;
  paymentProvider: string | null;
  pilgrimsCount: number | undefined;
  discountCodeId: string | null;
  discountAmount: number;
}

interface BookingCreationResult {
  id: string;
  bookingNumber: string;
  createdAt: string;
  paymentStatus: string;
  bookingStatus: string;
  version: number;
}

function validatePilgrimsCount(count: number): void {
  if (!count || count <= 0) {
    throw new BookingValidationError('Pilgrims count must be greater than 0');
  }
}

export class BookingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingValidationError';
  }
}

export class BookingNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingNotFoundError';
  }
}

async function enrichPricingData(input: BookingCreationInput) {
  const [enrichedRooms, enrichedExtras] = await Promise.all([
    enrichRoomPricing(input.roomSelection as Parameters<typeof enrichRoomPricing>[0]),
    enrichExtrasPricing({
      extrasSelection: input.extrasSelection as Parameters<
        typeof enrichExtrasPricing
      >[0]['extrasSelection'],
      organizationId: input.organizationId,
      tripId: input.tripId,
    }),
  ]);
  return { enrichedRooms, enrichedExtras };
}

async function resolvePilgrimsCount(input: BookingCreationInput): Promise<number> {
  const personTypes = await fetchPersonTypesForTrip(
    getSupabaseAdmin(),
    input.organizationId,
    input.tripId,
  );
  return calculatePilgrimsCount(input.pilgrimsCount, input.travelers ?? undefined, personTypes);
}

// Card #563 (PLAT-034): a departed trip (start date today or earlier,
// Amsterdam) takes no new bookings, imported ones included.
function assertTripNotDeparted(startDate: string | null): void {
  if (hasTripDeparted(startDate)) {
    throw new BookingValidationError(
      `Reis is al vertrokken (startdatum ${startDate}); boeken is niet meer mogelijk.`,
    );
  }
}

// Card #766: a Hajj trip takes no bookings, imported ones included.
function assertTripTakesBookings(trip: { type?: string | null; start_date: string | null }): void {
  if (isHajjTrip(trip)) {
    throw new BookingValidationError(
      'Een Hadj-reis kan niet online of via een import worden geboekt.',
    );
  }
  assertTripNotDeparted(trip.start_date);
}

export async function createBooking(input: BookingCreationInput): Promise<BookingCreationResult> {
  const trip = await fetchTripForBooking(input.tripId, input.organizationId);
  if (!trip) {
    throw new BookingNotFoundError('Trip not found or does not belong to organization');
  }
  assertTripTakesBookings(trip);

  const mainBooker = transformMainBooker(
    input.mainBooker as Parameters<typeof transformMainBooker>[0],
  );
  if (!isMainBookerValid(mainBooker)) {
    throw new BookingValidationError(
      'Missing required main booker fields (first_name, last_name, email, gender)',
    );
  }

  const normalizedPayment = normalizePaymentMethod(input.paymentMethod);
  const pilgrimsCount = await resolvePilgrimsCount(input);
  validatePilgrimsCount(pilgrimsCount);

  const { enrichedRooms, enrichedExtras } = await enrichPricingData(input);

  const booking = await callCreateBookingRpc({
    organizationId: input.organizationId,
    tripId: input.tripId,
    tripCode: trip.trip_code || '',
    mainBooker,
    roomSelection: enrichedRooms,
    pilgrimsCount,
    paymentMethod: normalizedPayment,
    calculatedAmounts: input.calculatedAmounts,
    extrasSelection: enrichedExtras,
    paymentProvider: input.paymentProvider,
    travelers: input.travelers,
    discountCodeId: input.discountCodeId,
    discountAmount: input.discountAmount || 0,
  });

  if (isCashPayment(input.paymentProvider)) {
    await createCashBookingAlert({
      organizationId: input.organizationId,
      tripId: input.tripId,
      bookingId: booking.booking_id,
      bookingNumber: booking.booking_number,
    });
  }

  return {
    id: booking.booking_id,
    bookingNumber: booking.booking_number,
    createdAt: booking.created_at,
    paymentStatus: booking.payment_status,
    bookingStatus: booking.booking_status,
    version: booking.version,
  };
}

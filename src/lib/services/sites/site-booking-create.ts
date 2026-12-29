import 'server-only';

import { runWithChaosScope } from '@/lib/chaos/chaos-scope';
import { createBooking } from '@/lib/services/booking/booking-create-service';
import { BookingValidationError } from '@/lib/services/booking/booking-errors';
import { buildBookingResultCookieValue } from '@/lib/services/booking/booking-result-cookie';
import { createBookingSchema } from '@/lib/validations';

import type { CreateBookingParams } from '@/lib/services/booking/booking-types';
import type { SiteBookingRequest } from '@/lib/validations/sites-v1.schema';
import type { siteBookingResponseSchema } from '@/lib/validations/sites-v1-response.schema';
import type { z } from 'zod';

// Card #756: POST /bookings books through createBooking with the
// organization of the site key, never one from the request. It answers the
// existing result proof (the value of the booking_result_proof cookie) in
// the body instead of setting a cookie; GET /bookings/{id}/result takes it
// back as `proof`.

type SiteBookingResponse = z.input<typeof siteBookingResponseSchema>;

export interface SiteBookingInput {
  organizationId: string;
  tripId: string;
  request: SiteBookingRequest;
  idempotencyKey: string | null;
}

function mainBookerOf(request: SiteBookingRequest): CreateBookingParams['main_booker'] {
  const booker = request.main_booker;
  return {
    first_name: booker.first_name,
    last_name: booker.last_name,
    email: booker.email,
    phone: booker.phone ?? null,
    gender: booker.gender,
    date_of_birth: booker.date_of_birth,
    address: booker.address ?? null,
    postal_code: booker.postal_code ?? null,
    city: booker.city ?? null,
    country: booker.country ?? null,
  };
}

export function toCreateBookingParams(input: SiteBookingInput): CreateBookingParams {
  const { request } = input;
  return {
    trip_id: input.tripId,
    organization_id: input.organizationId,
    main_booker: mainBookerOf(request),
    travelers: request.travelers,
    room_selection: request.room_selection,
    extras_selection: request.extras_selection,
    // The server prices the booking itself; client amounts are never read.
    calculated_amounts: {},
    payment_method: request.payment_method,
    payment_provider: request.payment_provider,
    discount_code_id: request.discount_code_id ?? null,
    expected_total_cents: request.expected_total_cents,
    currency: request.currency,
  };
}

// The same body checks as the public create route, on the mapped params.
function assertCreateBookingShape(params: CreateBookingParams): CreateBookingParams {
  const parsed = createBookingSchema.safeParse(params);
  if (!parsed.success) {
    throw new BookingValidationError({ key: 'public.apiMessages.mainBookerRequired' });
  }
  return parsed.data as CreateBookingParams;
}

export async function createSiteBooking(input: SiteBookingInput): Promise<SiteBookingResponse> {
  const params = assertCreateBookingShape(toCreateBookingParams(input));
  const result = await runWithChaosScope({ organizationId: input.organizationId }, () =>
    createBooking(params, { idempotencyKey: input.idempotencyKey }),
  );
  return {
    booking: {
      id: result.booking.id,
      booking_number: result.booking.booking_number,
      payment_status: result.booking.payment_status,
      booking_status: result.booking.booking_status,
    },
    result_proof: buildBookingResultCookieValue(result.booking.id),
  };
}

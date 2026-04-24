import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { canAccessOrganisation, getAuthenticatedOrganizer } from './organizer-auth';

import type {
  BookingWithMainBooker,
  GetBookingsByDiscountCodeResult,
} from '@/lib/actions/organizer/discount-code-types';

interface BookingPilgrim {
  first_name: string | null;
  last_name: string | null;
  type: string;
}

interface BookingRow {
  id: string;
  booking_number: string;
  total_amount: number;
  booking_status: string;
  payment_status: string;
  created_at: string;
  booking_pilgrims: BookingPilgrim[];
}

async function verifyDiscountCodeOwnership(
  discountCodeId: string,
  organisatieId: string,
): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('discount_codes')
    .select('id')
    .eq('id', discountCodeId)
    .eq('organisatie_id', organisatieId)
    .single();

  return !error && data !== null;
}

function findMainBooker(pilgrims: BookingPilgrim[]): BookingWithMainBooker['main_booker'] {
  const main = Array.isArray(pilgrims) ? pilgrims.find((bp) => bp.type === 'main') : null;
  if (!main) {
    return null;
  }
  return { first_name: main.first_name, last_name: main.last_name };
}

function transformBookings(bookings: BookingRow[]): BookingWithMainBooker[] {
  return bookings.map((booking) => ({
    id: booking.id,
    booking_number: booking.booking_number,
    total_amount: booking.total_amount,
    booking_status: booking.booking_status,
    payment_status: booking.payment_status,
    created_at: booking.created_at,
    main_booker: findMainBooker(booking.booking_pilgrims),
  }));
}

async function fetchBookingsForCode(params: {
  discountCodeId: string;
  organisatieId: string;
}): Promise<GetBookingsByDiscountCodeResult> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, booking_number, total_amount, booking_status, payment_status, created_at,
       booking_pilgrims (first_name, last_name, type)`,
    )
    .eq('discount_code_id', params.discountCodeId)
    .eq('organisation_id', params.organisatieId)
    .eq('booking_status', 'confirmed')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[getBookingsByDiscountCode] Error fetching bookings:', error);
    return { success: false, error: `Database error: ${error.message}` };
  }

  return { success: true, data: transformBookings(data as unknown as BookingRow[]) };
}

export async function getBookingsByDiscountCode(
  discountCodeId: string,
  organisatieId: string,
): Promise<GetBookingsByDiscountCodeResult> {
  try {
    const organizer = await getAuthenticatedOrganizer();
    if (!organizer) {
      return { success: false, error: 'Niet geautoriseerd' };
    }

    if (!canAccessOrganisation(organizer, organisatieId)) {
      return {
        success: false,
        error: 'Je kunt alleen boekingen van je eigen organisatie bekijken',
      };
    }

    const codeExists = await verifyDiscountCodeOwnership(discountCodeId, organisatieId);
    if (!codeExists) {
      return { success: false, error: 'Kortingscode niet gevonden' };
    }

    return fetchBookingsForCode({ discountCodeId, organisatieId });
  } catch (error: unknown) {
    console.error('[getBookingsByDiscountCode] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden';
    return { success: false, error: message };
  }
}

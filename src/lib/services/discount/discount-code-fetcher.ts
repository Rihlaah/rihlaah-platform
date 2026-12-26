import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { canAccessOrganization, getAuthenticatedOrganizer } from './organizer-auth';

import type { GetDiscountCodesResult } from '@/lib/actions/organizer/discount-code-types';
import type { DiscountCodeWithTrips } from '@/lib/types';

interface TripRelation {
  trip_id: string;
  trips: { id: string; trip_name: string; start_date: string; end_date: string } | null;
}

interface BookingDiscountRow {
  discount_amount: number | null;
  booking_status: string;
  payment_status: string;
}

interface DiscountCodeRow {
  discount_code_trips: TripRelation[];
  bookings: BookingDiscountRow[];
  [key: string]: unknown;
}

function isDiscountGiven(booking: BookingDiscountRow): boolean {
  return booking.booking_status === 'confirmed' && booking.payment_status !== 'refunded';
}

/** Card #753: the discount stored on each booking, so a later change of the code does not count. */
function sumDiscountAmounts(bookings: BookingDiscountRow[]): number {
  return bookings
    .filter(isDiscountGiven)
    .reduce((sum, booking) => sum + (booking.discount_amount ?? 0), 0);
}

function transformDiscountCodes(codes: DiscountCodeRow[]): DiscountCodeWithTrips[] {
  return codes.map((code) => {
    const tripRelations = code.discount_code_trips || [];
    const trips = tripRelations
      .map((relation) => relation.trips)
      .filter((trip): trip is NonNullable<typeof trip> => trip !== null);

    const total_discount_amount = sumDiscountAmounts(code.bookings || []);

    return { ...code, trips, total_discount_amount } as unknown as DiscountCodeWithTrips;
  });
}

async function fetchDiscountCodesFromDb(organizationId: string): Promise<GetDiscountCodesResult> {
  const { data, error } = await getSupabaseAdmin()
    .from('discount_codes')
    .select(
      `*, discount_code_trips (trip_id, trips (id, trip_name, start_date, end_date)), bookings (discount_amount, booking_status, payment_status)`,
    )
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false });

  if (error) {
    return { success: false, error: `Database error: ${error.message}` };
  }

  return { success: true, data: transformDiscountCodes(data as unknown as DiscountCodeRow[]) };
}

export async function getDiscountCodes(organizationId: string): Promise<GetDiscountCodesResult> {
  try {
    const organizer = await getAuthenticatedOrganizer(organizationId);
    if (!organizer) {
      return { success: false, error: 'Niet geautoriseerd' };
    }

    if (!canAccessOrganization(organizer, organizationId)) {
      return {
        success: false,
        error: 'Je kunt alleen kortingscodes van je eigen organisatie bekijken',
      };
    }

    return fetchDiscountCodesFromDb(organizationId);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden';
    return { success: false, error: message };
  }
}

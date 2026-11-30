import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { AmendmentDataError, AmendmentRefusalError } from './amendment-errors';
import { fetchTripAccommodationIds } from './amendment-trip-loader';

import type { BookingPersonRow, PersonExtraRow } from './amendment-types';

type AdminClient = ReturnType<typeof getSupabaseAdmin>;

const PERSON_COLUMNS =
  'id, type, first_name, last_name, email, person_type_label, preferred_roomtype, pilgrim_id';

function failIf(error: { message: string } | null, what: string): void {
  if (error) {
    throw new AmendmentDataError(`${what} read failed: ${error.message}`);
  }
}

/** The booking row (all columns, so columns of later backend tickets are optional). */
export async function fetchOrganizationBooking(
  bookingId: string,
  organizationId: string,
): Promise<Record<string, unknown>> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('*')
    .eq('id', bookingId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  failIf(error, 'booking');
  if (!data) {
    throw new AmendmentRefusalError('BOOKING_NOT_FOUND');
  }
  return data as Record<string, unknown>;
}

export async function fetchBookingPersons(bookingId: string): Promise<BookingPersonRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select(PERSON_COLUMNS)
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: true });
  failIf(error, 'booking pilgrims');
  return (data ?? []) as BookingPersonRow[];
}

/** booking_pilgrim_extras rows; `select('*')` because `unit_price` arrives with ticket 12. */
export async function fetchPersonExtraRows(bookingId: string): Promise<unknown[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrim_extras')
    .select('*')
    .eq('booking_id', bookingId);
  failIf(error, 'booking pilgrim extras');
  return (data ?? []) as PersonExtraRow[];
}

async function roomIdsOnTrip(client: AdminClient, roomIds: string[], tripId: string) {
  const accommodationIds = new Set(await fetchTripAccommodationIds(client, tripId));
  const { data, error } = await client
    .from('room_availability')
    .select('id, accommodation_id')
    .in('id', roomIds);
  failIf(error, 'room availability');
  const rooms = (data ?? []) as Array<{ id: string; accommodation_id: string }>;
  return new Set(
    rooms.filter((room) => accommodationIds.has(room.accommodation_id)).map((room) => room.id),
  );
}

/** Pilgrims of the booking that sit in a room of the booking's trip. */
export async function fetchAssignedPilgrimIds(
  pilgrimIds: string[],
  tripId: string,
): Promise<string[]> {
  if (pilgrimIds.length === 0) {
    return [];
  }
  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('room_assignments')
    .select('pilgrim_id, room_availability_id')
    .in('pilgrim_id', pilgrimIds);
  failIf(error, 'room assignments');
  const assignments = (data ?? []) as Array<{ pilgrim_id: string; room_availability_id: string }>;
  if (assignments.length === 0) {
    return [];
  }
  const onTrip = await roomIdsOnTrip(
    client,
    assignments.map((row) => row.room_availability_id),
    tripId,
  );
  return [
    ...new Set(
      assignments
        .filter((row) => onTrip.has(row.room_availability_id))
        .map((row) => row.pilgrim_id),
    ),
  ];
}

interface DiscountCodeRow {
  id: string;
  code: string;
  applies_to_all_trips: boolean | null;
}

export async function fetchDiscountCodeRow(codeId: unknown): Promise<DiscountCodeRow | null> {
  if (typeof codeId !== 'string' || !codeId) {
    return null;
  }
  const { data, error } = await getSupabaseAdmin()
    .from('discount_codes')
    .select('id, code, applies_to_all_trips')
    .eq('id', codeId)
    .maybeSingle();
  failIf(error, 'discount code');
  return (data as DiscountCodeRow | null) ?? null;
}

/** Card #642 §3: a kept code moves along only when it also applies to the new trip. */
export async function discountAppliesToTrip(
  code: DiscountCodeRow | null,
  tripId: string,
): Promise<boolean> {
  if (!code) {
    return false;
  }
  if (code.applies_to_all_trips !== false) {
    return true;
  }
  const { data, error } = await getSupabaseAdmin()
    .from('discount_code_trips')
    .select('trip_id')
    .eq('discount_code_id', code.id)
    .eq('trip_id', tripId);
  failIf(error, 'discount code trips');
  return (data ?? []).length > 0;
}

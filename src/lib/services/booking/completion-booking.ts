import { withRecordedMaximum, withRecordedUpgrade } from '@/lib/booking-extras/extras-assignment';
import { scopeExtrasToPersons } from '@/lib/booking-extras/partial-extras';
import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { type PersonTypeConfig, resolvePersonTypes } from '@/lib/types/person-type';

import { byDisplayNumber } from './booked-rooms';
import { BookingRpcError } from './booking-errors';
import { fetchBookingExtrasAssignment } from './booking-extras-service';

import type { CompletionTokenScope } from './completion-token-scope';
import type { BookedExtraAssignment } from '@/lib/booking-extras/extras-assignment';
import type { BookedRoom } from '@/lib/types/booked-room';

// What a completion token opens: the booking with its persons, rooms and extras. Read by the
// complete-profile page and by the site API (a client website with its own page).

export interface CompletionToken {
  id: string;
  booking_id: string;
  expires_at: string | null;
  used_at: string | null;
}

export interface CompletionPilgrim {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  type: string;
  person_type_category?: string | null;
  passport_number: string | null;
  preferred_roomtype: string | null;
  /** Card #865: the booked room of this type the person sleeps in. */
  preferred_room_number?: number | null;
  [key: string]: unknown;
}

export interface CompletionRoom {
  room_type_count_id?: string;
  room_type?: string;
  room_type_label?: string;
  quantity?: number;
  [key: string]: unknown;
}

export interface CompletionBooking {
  id: string;
  booking_number: string;
  total_amount: number;
  deposit_amount: number | null;
  payment_status: string;
  booking_status: string;
  organization_id: string;
  version?: number | null;
  main_booker_context?: CompletionPilgrim | null;
  room_selection: CompletionRoom[] | null;
  person_types_snapshot: unknown;
  /** Card #795: records the maximum per person of every booked extra. */
  extras_selection?: unknown;
  trip: {
    id: string;
    trip_name: string | null;
    start_date: string | null;
    end_date: string | null;
  } | null;
  booking_pilgrims: CompletionPilgrim[] | null;
}

export interface TokenWithBooking {
  token: CompletionToken;
  booking: CompletionBooking;
}

export async function fetchTokenWithBooking(token: string): Promise<TokenWithBooking | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('booking_completion_tokens')
    .select(
      `id, booking_id, expires_at, used_at,
      bookings!inner(
        id, booking_number, total_amount, deposit_amount, payment_status, booking_status, organization_id, version, room_selection, extras_selection, person_types_snapshot,
        trip:trips!left(id, trip_name, start_date, end_date),
        booking_pilgrims(id, pilgrim_id, first_name, last_name, email, type, birthdate, gender, phone, address, postal_code, city, country, person_type_label, person_type_category, preferred_roomtype, preferred_room_number, emergency_contact_name, emergency_contact_mobile, emergency_contact_relationship, passport_document_url, passport_photo_url, nationality, passport_number, passport_expiry_date, medical_conditions, wheelchair, spoken_languages)
      )`,
    )
    .eq('token', token)
    .single();

  if (error || !data) {
    return null;
  }

  const booking = data.bookings as unknown as CompletionBooking | null;
  if (!booking) {
    return null;
  }

  await attachPilgrimCountryCodes(booking);

  return {
    token: {
      id: data.id,
      booking_id: data.booking_id,
      expires_at: data.expires_at,
      used_at: data.used_at,
    },
    booking,
  };
}

async function attachPilgrimCountryCodes(booking: CompletionBooking): Promise<void> {
  const pilgrimIds = (booking.booking_pilgrims ?? [])
    .map((bp) => bp.pilgrim_id as string | null)
    .filter((id): id is string => !!id);

  if (pilgrimIds.length === 0) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: pilgrimRows } = await supabase
    .from('pilgrims')
    .select('id, country_code')
    .in('id', pilgrimIds);

  const codeById = new Map<string, string | null>();
  (pilgrimRows ?? []).forEach((row) => {
    codeById.set(row.id as string, (row.country_code as string | null) ?? null);
  });

  (booking.booking_pilgrims ?? []).forEach((bp) => {
    const pid = bp.pilgrim_id as string | null;
    bp.country_code = pid ? (codeById.get(pid) ?? null) : null;
  });
}

export function isTokenExpired(tokenData: CompletionToken): boolean {
  return !!tokenData.expires_at && new Date(tokenData.expires_at) < new Date();
}

/** Card #865: every room the booking pays for. Failing loudly: no fallback to room types. */
export async function fetchBookingRoomInventory(bookingId: string): Promise<BookedRoom[]> {
  const { data, error } = await getSupabaseAdmin().rpc('booking_room_inventory', {
    p_booking_id: bookingId,
  });
  if (error) {
    throw new BookingRpcError(`Room inventory failed: ${error.message}`);
  }
  return byDisplayNumber((data ?? []) as BookedRoom[]);
}

export function applySoftReset(booking: CompletionBooking): CompletionBooking {
  const mainBooker = booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main');

  if (!mainBooker) {
    return booking;
  }

  const isFreshSession = !mainBooker.passport_number || mainBooker.passport_number.trim() === '';

  if (isFreshSession && booking.booking_pilgrims) {
    return {
      ...booking,
      // Card #865: a numbered room is an explicit choice and stays.
      booking_pilgrims: booking.booking_pilgrims.map((pilgrim) =>
        pilgrim.preferred_room_number ? pilgrim : { ...pilgrim, preferred_roomtype: null },
      ),
    };
  }

  return booking;
}

/**
 * Prefers the booking's own `person_types_snapshot` (set at booking time) so
 * a completed booking keeps pricing an organizer later reconfigures for new
 * bookings; falls back to the trip's live config when no snapshot exists
 * (legacy bookings created before this column was backfilled).
 */
export async function resolveBookingPersonTypes(
  booking: CompletionBooking,
): Promise<PersonTypeConfig[]> {
  if (booking.person_types_snapshot) {
    return resolvePersonTypes(booking.person_types_snapshot, null);
  }
  const supabase = getSupabaseAdmin();
  return fetchPersonTypesForTrip(supabase, booking.organization_id, booking.trip?.id ?? '');
}

/**
 * Booked extras the main booker has to assign (card #612). Only the token
 * holder's flow renders this page, so no extra role check is needed. A read
 * failure must not lock the booker out of the form: the final completion RPC
 * still refuses unassigned extras on its own.
 */
export async function loadBookedExtras(
  booking: CompletionBooking,
  token: string,
  scope: CompletionTokenScope,
) {
  try {
    const booked = await fetchBookingExtrasAssignment({ bookingId: booking.id, token });
    const extras = withRecordedUpgrade(
      withRecordedMaximum(booked, booking.extras_selection),
      booking.extras_selection,
    );
    return scope.isPartial ? scopeExtrasToPersons(extras, scope.bookingPilgrimIds) : extras;
  } catch (error) {
    console.error('[complete-profile] could not load booked extras', error);
    return [] as BookedExtraAssignment[];
  }
}

import { supabase } from '@/lib/supabase/client';

import type {
  BookedExtraAssignment,
  ExtraAssignmentPayload,
} from '@/lib/booking-extras/extras-assignment';
import type {
  TripExtrasSummaryRow,
  TripPilgrimExtraRow,
} from '@/lib/booking-extras/trip-extras-list';

/** Thrown with the backend error code (PostgREST `message`) so callers can map it. */
export class BookedExtrasRpcError extends Error {}

export interface BookingExtrasAssignmentRow extends BookedExtraAssignment {
  show_in_guide_pilgrim_list: boolean;
}

export async function fetchTripPilgrimExtras(tripId: string): Promise<TripPilgrimExtraRow[]> {
  const { data, error } = await supabase.rpc('get_trip_pilgrim_extras', { p_trip_id: tripId });
  if (error) {
    throw new BookedExtrasRpcError(error.message);
  }
  return (data ?? []) as TripPilgrimExtraRow[];
}

export async function fetchTripExtrasSummary(tripId: string): Promise<TripExtrasSummaryRow[]> {
  const { data, error } = await supabase.rpc('get_trip_extras_summary', { p_trip_id: tripId });
  if (error) {
    throw new BookedExtrasRpcError(error.message);
  }
  return (data ?? []) as TripExtrasSummaryRow[];
}

export async function fetchBookingExtrasAssignment(
  bookingId: string,
): Promise<BookingExtrasAssignmentRow[]> {
  const { data, error } = await supabase.rpc('get_booking_extras_assignment', {
    p_booking_id: bookingId,
  });
  if (error) {
    throw new BookedExtrasRpcError(error.message);
  }
  return (data ?? []) as BookingExtrasAssignmentRow[];
}

/** Organiser path: the signed-in user's session, no completion token. */
export async function saveExtraAssignment(
  bookingId: string,
  payload: ExtraAssignmentPayload,
): Promise<void> {
  const { error } = await supabase.rpc('set_booking_pilgrim_extra_assignment', {
    p_booking_id: bookingId,
    p_extra_code: payload.extra_code,
    p_assignments: payload.assignments,
  });
  if (error) {
    throw new BookedExtrasRpcError(error.message);
  }
}

/** Card #804: false when the column cannot be read; it only decides a badge. */
export async function fetchIsAdminEntered(bookingId: string): Promise<boolean> {
  const { data } = await supabase
    .from('bookings')
    .select('created_by_admin_auth_user_id')
    .eq('id', bookingId)
    .maybeSingle();
  const row = data as { created_by_admin_auth_user_id?: string | null } | null;
  return Boolean(row?.created_by_admin_auth_user_id);
}

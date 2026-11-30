import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Read side of the booking analytics page (card #186). Trips, bookings and
 * room types come from the `get_booking_analytics_*` RPCs, which return only
 * the columns the page shows and admit an organizer, an admin acting for the
 * organization, or a `marketer` of it. A marketer has no SELECT access to the
 * trips / bookings tables themselves.
 */

export interface AnalyticsTrip {
  id: string;
  trip_name: string;
  start_date?: string | null;
}

export interface AnalyticsRoomType {
  id: string;
  room_type: string;
}

/** Trips of the organization, newest first; `null` when the call fails. */
export async function fetchAnalyticsTrips(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<AnalyticsTrip[] | null> {
  const { data, error } = await supabase.rpc('get_booking_analytics_trips', {
    p_organization_id: organizationId,
  });
  if (error) {
    return null;
  }
  return (data as AnalyticsTrip[] | null) ?? [];
}

/** Confirmed and cancelled bookings of the trips, newest first. */
export async function fetchAnalyticsBookings<BookingRow>(
  supabase: SupabaseClient,
  organizationId: string,
  tripIds: string[],
): Promise<BookingRow[]> {
  const { data, error } = await supabase.rpc('get_booking_analytics_bookings', {
    p_organization_id: organizationId,
    p_trip_ids: tripIds,
  });
  if (error) {
    return [];
  }
  return (data as BookingRow[] | null) ?? [];
}

/** Room types of the trips' accommodations (room_type_count id → name). */
export async function fetchAnalyticsRoomTypes(
  supabase: SupabaseClient,
  organizationId: string,
  tripIds: string[],
): Promise<AnalyticsRoomType[]> {
  if (tripIds.length === 0) {
    return [];
  }
  const { data, error } = await supabase.rpc('get_booking_analytics_room_types', {
    p_organization_id: organizationId,
    p_trip_ids: tripIds,
  });
  if (error) {
    return [];
  }
  return (data as AnalyticsRoomType[] | null) ?? [];
}

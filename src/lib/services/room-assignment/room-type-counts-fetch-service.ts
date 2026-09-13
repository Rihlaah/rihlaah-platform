import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { RoomTypePlaces } from './types';
import type { RoomTypeCount } from '@/lib/types';

/** `room_type_counts.places` is NOT NULL; legacy reads still guard for null. */
const DEFAULT_PLACES = 1;

interface RoomTypePlacesRow {
  room_type: string;
  places: number | null;
}

// Server-side fetch for room_type_counts. Same admin-routing pattern as
// the room-availability and unassigned-reasons fetchers: avoids the RLS
// evaluation cost that was tripping the PostgREST statement timeout when
// the kamerindeling page fires multiple cold queries in parallel.

export async function getRoomTypeCountsForAccommodation(
  accommodationId: string,
): Promise<RoomTypeCount[]> {
  const client = getSupabaseAdmin();

  const { data, error } = await client
    .from('room_type_counts')
    .select('*')
    .eq('accommodation_id', accommodationId)
    .order('room_type', { ascending: true });

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return (data ?? []) as RoomTypeCount[];
}

function toRoomTypePlaces(rows: RoomTypePlacesRow[]): RoomTypePlaces {
  const places: Record<string, number> = {};

  for (const row of rows) {
    places[row.room_type] = row.places ?? DEFAULT_PLACES;
  }

  return places;
}

/**
 * Capacity per bookable room type, as stored by the organizer. The room
 * matcher chunks bookings on these numbers instead of parsing room type names.
 */
export async function getRoomTypePlacesForAccommodation(
  accommodationId: string,
): Promise<RoomTypePlaces> {
  const client = getSupabaseAdmin();

  const { data, error } = await client
    .from('room_type_counts')
    .select('room_type, places')
    .eq('accommodation_id', accommodationId);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return toRoomTypePlaces((data ?? []) as RoomTypePlacesRow[]);
}

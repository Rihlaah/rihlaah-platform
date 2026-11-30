import { groupService } from '@/lib/repositories/group-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { TripWithDetails } from '@/lib/types';
import type { SupabaseClient } from '@supabase/supabase-js';

// Server-side consolidator for the trip detail page.
//
// Why this exists: the trip dashboard used to issue five concurrent
// PostgREST queries from the browser, each going through RLS. On cold
// connections that pattern was tripping the 8 s statement timeout
// (Postgres 57014). Running the same fetches server-side with the
// service-role client lets us reuse one connection, skip RLS, and
// return a single payload to the client.

// Flights are read with `*` on purpose: the flight edit form writes back the
// departure_airport_id / arrival_airport_id / airline_id columns added by the
// card #248 migration, and naming them here would turn a database that has
// not received that migration yet (preview, or a platform deploy that lands
// before the backend one) into a 500 for the whole trip dashboard. With `*`
// the ids are simply absent until the migration lands and the page degrades
// to the "(niet in lijst)" fallback instead.
const TRIP_FLIGHT_DASHBOARD_COLUMNS = '*';

const TRIP_ACCOMMODATION_DASHBOARD_COLUMNS =
  'id, trip_id, city, hotel_name, check_in_date, check_out_date, check_in_time, check_out_time';

const TRIP_TRANSPORT_DASHBOARD_COLUMNS =
  'id, trip_id, route_name, transport_type, transport_date, transport_time';

const TRIP_PILGRIM_DASHBOARD_COLUMNS =
  '*, pilgrim:pilgrims(id, first_name, last_name, email, mobile, profile_photo_url)';

type DashboardClient = SupabaseClient;

interface TripPilgrimRow {
  pilgrim: { id: string };
  room_type_booked?: string | null;
  // Absent while the backend has no trip_pilgrims.booking_pilgrim_id column yet.
  booking_pilgrim_id?: string | null;
  booking_number?: string | null;
}

interface BookingLink {
  bookingId: string;
  bookingNumber: string | null;
}

interface BookingPilgrimLinkRow {
  id: string;
  booking_id: string;
  booking: { booking_number: string | null } | null;
}

interface GroupPilgrimRow {
  pilgrim_id: string;
  group: { id: string; group_name: string; trip_id: string } | null;
}

async function fetchTripDetails(client: DashboardClient, tripId: string) {
  const { data, error } = await client
    .from('trips')
    .select('*, begeleider:guides(id, first_name, last_name)')
    .eq('id', tripId)
    .single();

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return data;
}

async function fetchTripRelatedData(client: DashboardClient, tripId: string) {
  const [flights, accommodations, transport, tripPilgrims] = await Promise.all([
    client
      .from('trip_flights')
      .select(TRIP_FLIGHT_DASHBOARD_COLUMNS)
      .eq('trip_id', tripId)
      .order('flight_type', { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          throw new Error(`Database error: ${error.message}`);
        }
        return data || [];
      }),
    client
      .from('trip_accommodations')
      .select(TRIP_ACCOMMODATION_DASHBOARD_COLUMNS)
      .eq('trip_id', tripId)
      .order('check_in_date', { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          throw new Error(`Database error: ${error.message}`);
        }
        return data || [];
      }),
    client
      .from('trip_transport')
      .select(TRIP_TRANSPORT_DASHBOARD_COLUMNS)
      .eq('trip_id', tripId)
      .order('transport_date', { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          throw new Error(`Database error: ${error.message}`);
        }
        return data || [];
      }),
    client
      .from('trip_pilgrims')
      .select(TRIP_PILGRIM_DASHBOARD_COLUMNS)
      .eq('trip_id', tripId)
      .then(({ data, error }) => {
        if (error) {
          throw new Error(`Database error: ${error.message}`);
        }
        return data || [];
      }),
  ]);

  return { flights, accommodations, transport, tripPilgrims };
}

// Card #636: resolves trip_pilgrims.booking_pilgrim_id to the booking, so the
// trip page can link to it and name its booking number.
async function fetchBookingLinks(
  client: DashboardClient,
  tripPilgrims: TripPilgrimRow[],
): Promise<Map<string, BookingLink>> {
  const bookingPilgrimIds = tripPilgrims
    .map((tp) => tp.booking_pilgrim_id)
    .filter((id): id is string => Boolean(id));
  const links = new Map<string, BookingLink>();
  if (bookingPilgrimIds.length === 0) {
    return links;
  }

  const { data, error } = await client
    .from('booking_pilgrims')
    .select('id, booking_id, booking:bookings(booking_number)')
    .in('id', bookingPilgrimIds);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  for (const row of (data ?? []) as unknown as BookingPilgrimLinkRow[]) {
    links.set(row.id, {
      bookingId: row.booking_id,
      bookingNumber: row.booking?.booking_number ?? null,
    });
  }
  return links;
}

// A pilgrim row can be linked to several trips (complete-profile matches
// existing pilgrims by e-mail / passport / name + birthdate) and holds one
// group_pilgrims row per trip, so the lookup must be scoped to this trip or
// a group from another trip shows up on a trip that has no groups at all
// (card #243).
async function buildPilgrimsWithGroups(
  client: DashboardClient,
  tripId: string,
  tripPilgrims: TripPilgrimRow[],
) {
  if (tripPilgrims.length === 0) {
    return [];
  }

  const pilgrimIds = tripPilgrims.map((tp) => tp.pilgrim.id);

  const { data: groupPilgrims, error } = await client
    .from('group_pilgrims')
    .select('pilgrim_id, group:groups(id, group_name, trip_id)')
    .eq('trip_id', tripId)
    .in('pilgrim_id', pilgrimIds);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  const pilgrimGroupMap = new Map<string, string | null>();
  (groupPilgrims as unknown as GroupPilgrimRow[])?.forEach((gp) => {
    // The joined group must belong to this trip too, whatever the link row says.
    const group = gp.group?.trip_id === tripId ? gp.group : null;
    pilgrimGroupMap.set(gp.pilgrim_id, group?.group_name ?? null);
  });

  const bookingLinks = await fetchBookingLinks(client, tripPilgrims);

  return tripPilgrims.map((tp) => {
    const bookingPilgrimId = tp.booking_pilgrim_id ?? null;
    const link = bookingPilgrimId ? bookingLinks.get(bookingPilgrimId) : undefined;
    return {
      ...tp.pilgrim,
      group_name: pilgrimGroupMap.get(tp.pilgrim.id) ?? null,
      room_type_booked: tp.room_type_booked ?? null,
      booking_pilgrim_id: bookingPilgrimId,
      booking_number: link?.bookingNumber ?? tp.booking_number ?? null,
      booking_id: link?.bookingId ?? null,
    };
  });
}

export async function getTripDashboardData(tripId: string): Promise<TripWithDetails> {
  const client = getSupabaseAdmin();

  const [trip, relatedData, groups] = await Promise.all([
    fetchTripDetails(client, tripId),
    fetchTripRelatedData(client, tripId),
    groupService.getSummariesByTripId(tripId, true),
  ]);

  const { flights, accommodations, transport, tripPilgrims } = relatedData;
  const pilgrimsWithGroups = await buildPilgrimsWithGroups(
    client,
    tripId,
    tripPilgrims as unknown as TripPilgrimRow[],
  );

  return {
    ...trip,
    flights,
    accommodations,
    transport,
    pilgrims: pilgrimsWithGroups,
    groups: groups || [],
  } as TripWithDetails;
}

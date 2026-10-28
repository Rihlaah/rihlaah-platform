import { getSupabaseAdmin } from '@/lib/supabase/admin';

export interface PilgrimFutureTrip {
  id: string;
  trip_name: string;
  start_date: string;
  end_date: string;
  status: string;
  organization_id: string;
}

interface TripPilgrimTripRow {
  trips: PilgrimFutureTrip | PilgrimFutureTrip[] | null;
}

const TRIP_SELECT = 'trips!inner(id, trip_name, start_date, end_date, status, organization_id)';

function normalizeTrip(row: TripPilgrimTripRow): PilgrimFutureTrip | null {
  const trip = Array.isArray(row.trips) ? row.trips[0] : row.trips;
  return trip ?? null;
}

function byStartDate(tripA: PilgrimFutureTrip, tripB: PilgrimFutureTrip): number {
  return new Date(tripA.start_date).getTime() - new Date(tripB.start_date).getTime();
}

export async function listTripsForPilgrim(pilgrimId: string): Promise<PilgrimFutureTrip[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select(TRIP_SELECT)
    .eq('pilgrim_id', pilgrimId)
    .neq('trips.status', 'cancelled');

  if (error) {
    throw new Error(`Failed to load trips for pilgrim: ${error.message}`);
  }
  return ((data ?? []) as unknown as TripPilgrimTripRow[])
    .map(normalizeTrip)
    .filter((trip): trip is PilgrimFutureTrip => trip !== null)
    .sort(byStartDate);
}

import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Trip-window helpers of the pilgrim profile and make-independent. The
// recovery-link "Opnieuw uitnodigen" that lived here was replaced by the
// activation-token resend (card #618, AccountActivationResendButton).

interface UpcomingTripDetails {
  name: string | null;
  startDate: string | null;
  endDate: string | null;
}

interface NestedTripRow {
  trip_name: string;
  start_date: string;
  end_date: string;
}

function extractTripDetails(
  row: { trips: NestedTripRow | NestedTripRow[] | null } | null,
): UpcomingTripDetails | null {
  if (!row?.trips || Array.isArray(row.trips)) {
    return null;
  }
  return {
    name: row.trips.trip_name ?? null,
    startDate: row.trips.start_date ?? null,
    endDate: row.trips.end_date ?? null,
  };
}

async function fetchUpcomingTripDetails(pilgrimId: string): Promise<UpcomingTripDetails | null> {
  const supabase = getSupabaseAdmin();
  const today = new Date().toISOString().split('T')[0];

  const { data: upcoming } = await supabase
    .from('trip_pilgrims')
    .select('trips(trip_name, start_date, end_date)')
    .eq('pilgrim_id', pilgrimId)
    .gte('trips.start_date', today)
    .order('trips.start_date', { ascending: true })
    .limit(1)
    .single();

  const upcomingDetails = extractTripDetails(
    upcoming as { trips: NestedTripRow | NestedTripRow[] | null } | null,
  );
  if (upcomingDetails) {
    return upcomingDetails;
  }

  const { data: recent } = await supabase
    .from('trip_pilgrims')
    .select('trips(trip_name, start_date, end_date)')
    .eq('pilgrim_id', pilgrimId)
    .order('trips.start_date', { ascending: false })
    .limit(1)
    .single();

  return extractTripDetails(recent as { trips: NestedTripRow | NestedTripRow[] | null } | null);
}

// Name-only view kept for callers that only need the trip name
// (make-independent-service).
export async function fetchUpcomingTripName(pilgrimId: string): Promise<string | null> {
  const details = await fetchUpcomingTripDetails(pilgrimId);
  return details?.name ?? null;
}

export interface WindowStatus {
  isWindowOpen: boolean;
  availableFrom: string | null;
}

const END_OF_DAY_HOUR = 23;
const END_OF_DAY_MINUTE = 59;
const END_OF_DAY_SECOND = 59;
const END_OF_DAY_MILLISECOND = 999;

type TripRow = {
  start_date: string;
  end_date: string;
  show_schedule_days_before_departure: number | null;
  auto_deactivate_pilgrims_days_after_trip: number | null;
};

function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function endOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(END_OF_DAY_HOUR, END_OF_DAY_MINUTE, END_OF_DAY_SECOND, END_OF_DAY_MILLISECOND);
  return result;
}

function computeTripWindow(trip: TripRow): { windowStart: Date; windowEnd: Date } {
  const windowStart = new Date(trip.start_date);
  windowStart.setDate(windowStart.getDate() - (trip.show_schedule_days_before_departure ?? 0));

  const windowEnd = new Date(trip.end_date);
  windowEnd.setDate(windowEnd.getDate() + (trip.auto_deactivate_pilgrims_days_after_trip ?? 0));

  return { windowStart: startOfDay(windowStart), windowEnd: endOfDay(windowEnd) };
}

function formatDutchDate(date: Date): string {
  return date.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
}

function hasOpenWindow(trips: TripRow[], today: Date): boolean {
  return trips.some((trip) => {
    const { windowStart, windowEnd } = computeTripWindow(trip);
    return today >= windowStart && today <= windowEnd;
  });
}

function findEarliestFutureOpen(trips: TripRow[], today: Date): Date | null {
  let earliest: Date | null = null;
  for (const trip of trips) {
    const { windowStart } = computeTripWindow(trip);
    if (windowStart > today && (!earliest || windowStart < earliest)) {
      earliest = windowStart;
    }
  }
  return earliest;
}

async function fetchPilgrimTripRows(pilgrimId: string): Promise<TripRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select(
      'trips(start_date, end_date, show_schedule_days_before_departure, auto_deactivate_pilgrims_days_after_trip)',
    )
    .eq('pilgrim_id', pilgrimId);

  if (error || !data) {
    return [];
  }

  return data
    .map((row) => row.trips as unknown as TripRow | null)
    .filter((trip): trip is TripRow => Boolean(trip?.start_date && trip?.end_date));
}

export async function computeWindowStatus(pilgrimId: string): Promise<WindowStatus> {
  const today = startOfDay(new Date());
  const trips = await fetchPilgrimTripRows(pilgrimId);

  if (hasOpenWindow(trips, today)) {
    return { isWindowOpen: true, availableFrom: null };
  }

  const earliestFutureOpen = findEarliestFutureOpen(trips, today);
  return {
    isWindowOpen: false,
    availableFrom: earliestFutureOpen ? formatDutchDate(earliestFutureOpen) : null,
  };
}

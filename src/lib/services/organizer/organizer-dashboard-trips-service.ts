import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { authenticateOrganizer } from './organizer-auth';
import { OrganizerDatabaseError } from './organizer-service-errors';

import type { Trip } from '@/lib/types';

interface DashboardTripsInput {
  authHeader: string | null;
  organizationId?: string | null;
}

const DASHBOARD_TRIPS_SELECT = `
  id,
  organization_id,
  trip_name,
  trip_code,
  start_date,
  end_date,
  status,
  lead_guide_id,
  guides_info,
  groups(count),
  trip_pilgrims(count),
  trip_accommodations(id, city, check_in_date, check_out_date),
  begeleider:guides!trips_lead_guide_id_fkey(id, first_name, last_name)
`;

type SummaryRow = {
  guides_info: string | null;
  begeleider:
    | { first_name: string; last_name: string }
    | { first_name: string; last_name: string }[]
    | null;
  groups: { count: number }[] | null;
  trip_pilgrims: { count: number }[] | null;
  [key: string]: unknown;
};

function mapDashboardRow(row: unknown): Trip {
  const trip = row as SummaryRow;
  const guide = Array.isArray(trip.begeleider) ? trip.begeleider[0] : trip.begeleider;
  return {
    ...trip,
    guides_info: trip.guides_info ?? (guide ? `${guide.first_name} ${guide.last_name}` : null),
    pilgrim_count: trip.trip_pilgrims?.[0]?.count ?? 0,
    groups_count: trip.groups?.[0]?.count ?? 0,
  } as unknown as Trip;
}

export async function getOrganizerDashboardTrips(input: DashboardTripsInput): Promise<Trip[]> {
  const { organizationId } = await authenticateOrganizer(input.authHeader, input.organizationId);

  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select(DASHBOARD_TRIPS_SELECT)
    .eq('organization_id', organizationId)
    .order('start_date', { ascending: false });

  if (error) {
    throw new OrganizerDatabaseError(`Dashboard trips query failed: ${error.message}`);
  }

  return (data ?? []).map(mapDashboardRow);
}

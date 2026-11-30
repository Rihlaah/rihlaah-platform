import { formatTripGuideNames } from '@/lib/helpers/group-guides';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { authenticateOrganizer } from './organizer-auth';
import { OrganizerDatabaseError } from './organizer-service-errors';

import type { GroupGuide, Trip } from '@/lib/types';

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
  groups(id, guides:group_guides(...guides!inner(id, first_name, last_name))),
  trip_pilgrims(count),
  trip_accommodations(id, city, check_in_date, check_out_date)
`;

type SummaryRow = {
  groups: { id: string; guides: GroupGuide[] | null }[] | null;
  trip_pilgrims: { count: number }[] | null;
  [key: string]: unknown;
};

function mapDashboardRow(row: unknown): Trip {
  const trip = row as SummaryRow;
  return {
    ...trip,
    guides_info: formatTripGuideNames(trip.groups),
    pilgrim_count: trip.trip_pilgrims?.[0]?.count ?? 0,
    groups_count: trip.groups?.length ?? 0,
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

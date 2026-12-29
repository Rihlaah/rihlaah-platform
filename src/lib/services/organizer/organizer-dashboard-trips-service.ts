import {
  formatTripGuideNames,
  GROUP_GUIDES_EMBED,
  type GroupGuideLink,
  LEAD_GUIDE_EMBED,
  toGroupsWithGuides,
} from '@/lib/helpers/group-guides';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';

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
  ${LEAD_GUIDE_EMBED},
  groups(id, ${GROUP_GUIDES_EMBED}),
  trip_pilgrims(count),
  trip_accommodations(id, city, check_in_date, check_out_date)
`;

type SummaryRow = {
  groups: { id: string; group_guides: GroupGuideLink[] | null }[] | null;
  lead_guide: GroupGuide | null;
  trip_pilgrims: { count: number }[] | null;
  [key: string]: unknown;
};

function mapDashboardRow(row: unknown): Trip {
  const trip = row as SummaryRow;
  const groups = toGroupsWithGuides(trip.groups);
  return {
    ...trip,
    groups,
    guides_info: formatTripGuideNames(groups, trip.lead_guide),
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
    // Card #766: Hajj trips are listed in the Hadj section only.
    .eq('type', UMRAH_TRIP_TYPE)
    .order('start_date', { ascending: false })
    // Unique final key: the dashboard keeps the first two upcoming trips of this order, and
    // trips share start dates.
    .order('id', { ascending: true });

  if (error) {
    throw new OrganizerDatabaseError(`Dashboard trips query failed: ${error.message}`);
  }

  return (data ?? []).map(mapDashboardRow);
}

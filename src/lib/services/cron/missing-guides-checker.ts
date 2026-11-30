import {
  checkerOutcomeFor,
  type OrgAlertInput,
  type OrgAlertUrgency,
  raiseOrgAlert,
} from '@/lib/services/alerts/raise-org-alert';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { buildDateWindow, calculateDaysFromNow } from './cron-date-utils';

import type { CheckerResult } from './overdue-payments-checker';

const MISSING_GUIDES_CHECK_WINDOW_DAYS = 14;
const HIGH_URGENCY_THRESHOLD_DAYS = 7;

interface TripRecord {
  id: string;
  trip_name: string;
  start_date: string;
  organization_id: string;
  status: string;
}

interface GroupRecord {
  id: string;
  group_name: string;
  trip_id: string;
}

interface GroupWithGuidesRecord extends GroupRecord {
  group_guides: { guide_id: string }[] | null;
}

interface AlertBuildParams {
  trip: TripRecord;
  group: GroupRecord;
  urgency: OrgAlertUrgency;
  message: string;
}

async function fetchUpcomingTrips(
  todayString: string,
  futureString: string,
): Promise<TripRecord[] | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('id, trip_name, start_date, organization_id, status')
    .gte('start_date', todayString)
    .lte('start_date', futureString)
    .neq('status', 'cancelled');

  if (error) {
    return null;
  }
  return (data as TripRecord[]) ?? [];
}

// Card #610: a group is without a guide when it has no group_guides row.
async function fetchGroupsWithoutGuide(tripId: string): Promise<GroupRecord[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('groups')
    .select('id, group_name, trip_id, group_guides(guide_id)')
    .eq('trip_id', tripId);

  if (error) {
    return [];
  }
  return ((data as GroupWithGuidesRecord[]) ?? [])
    .filter((group) => (group.group_guides ?? []).length === 0)
    .map(({ group_guides: _guides, ...group }) => group);
}

function buildMissingGuideMessage(
  group: GroupRecord,
  trip: TripRecord,
  daysUntilStart: number,
): string {
  const daysText = daysUntilStart === 1 ? 'dag' : 'dagen';
  return `Groep '${group.group_name}' van reis '${trip.trip_name}' heeft nog geen begeleider. Vertrek over ${daysUntilStart} ${daysText}. Wijs een begeleider toe via de groepspagina.`;
}

async function hasExistingMissingGuideAlert(tripId: string, groupName: string): Promise<boolean> {
  const { data } = await getSupabaseAdmin()
    .from('org_alerts')
    .select('id')
    .eq('trip_id', tripId)
    .eq('category', 'operational')
    .eq('title', 'Geen begeleider toegewezen')
    .eq('is_resolved', false)
    .like('message', `%Groep '${groupName}'%`)
    .maybeSingle();

  return data !== null;
}

// org_alerts has no resource_id column, so the group is identified through the
// message text (see hasExistingMissingGuideAlert) and the action link.
function buildMissingGuideAlert({
  trip,
  group,
  urgency,
  message,
}: AlertBuildParams): OrgAlertInput {
  return {
    organizationId: trip.organization_id,
    tripId: trip.id,
    category: 'operational',
    urgency,
    title: 'Geen begeleider toegewezen',
    message,
    actionLink: `/dashboard/organisator/reizen/${trip.id}/groepen/${group.id}`,
  };
}

async function processGroupGuideCheck(
  trip: TripRecord,
  group: GroupRecord,
  daysUntilStart: number,
): Promise<'created' | 'skipped' | 'ignored'> {
  const alreadyAlerted = await hasExistingMissingGuideAlert(trip.id, group.group_name);
  if (alreadyAlerted) {
    return 'skipped';
  }

  const urgency = daysUntilStart <= HIGH_URGENCY_THRESHOLD_DAYS ? 'high' : 'medium';
  const message = buildMissingGuideMessage(group, trip, daysUntilStart);
  const alert = buildMissingGuideAlert({ trip, group, urgency, message });
  return checkerOutcomeFor(await raiseOrgAlert(getSupabaseAdmin(), alert));
}

async function processTripGuideChecks(
  trip: TripRecord,
): Promise<{ created: number; skipped: number; checked: number }> {
  const groups = await fetchGroupsWithoutGuide(trip.id);
  if (groups.length === 0) {
    return { created: 0, skipped: 0, checked: 0 };
  }

  const daysUntilStart = calculateDaysFromNow(trip.start_date);
  let created = 0;
  let skipped = 0;

  for (const group of groups) {
    try {
      const outcome = await processGroupGuideCheck(trip, group, daysUntilStart);
      if (outcome === 'created') {
        created++;
      }
      if (outcome === 'skipped') {
        skipped++;
      }
    } catch {
      // intentionally ignored
    }
  }

  return { created, skipped, checked: groups.length };
}

export async function checkMissingGuides(): Promise<CheckerResult> {
  const { todayString, futureString } = buildDateWindow(MISSING_GUIDES_CHECK_WINDOW_DAYS);

  const trips = await fetchUpcomingTrips(todayString, futureString);
  if (trips === null) {
    return { success: false, error: 'Failed to fetch trips', alertsCreated: 0 };
  }
  if (trips.length === 0) {
    return { success: true, alertsCreated: 0, checked: 0 };
  }

  let alertsCreated = 0;
  let alertsSkipped = 0;
  let groupsChecked = 0;

  for (const trip of trips) {
    try {
      const { created, skipped, checked } = await processTripGuideChecks(trip);
      alertsCreated += created;
      alertsSkipped += skipped;
      groupsChecked += checked;
    } catch {
      // intentionally ignored
    }
  }

  return { success: true, alertsCreated, alertsSkipped, checked: groupsChecked };
}

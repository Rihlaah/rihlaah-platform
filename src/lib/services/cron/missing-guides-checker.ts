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
  guide_id: string | null;
  trip_id: string;
}

interface AlertInsertPayload {
  organization_id: string;
  trip_id: string;
  category: string;
  urgency: string;
  title: string;
  message: string;
  action_link: string;
  is_resolved: boolean;
  resource_id?: string;
}

interface AlertBuildParams {
  trip: TripRecord;
  group: GroupRecord;
  urgency: string;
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
    console.error('[MissingGuides] Error fetching trips:', error);
    return null;
  }
  return (data as TripRecord[]) ?? [];
}

async function fetchGroupsWithoutGuide(tripId: string): Promise<GroupRecord[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('groups')
    .select('id, group_name, guide_id, trip_id')
    .eq('trip_id', tripId)
    .is('guide_id', null);

  if (error) {
    console.error(`[MissingGuides] Error fetching groups for trip ${tripId}:`, error);
    return [];
  }
  return (data as GroupRecord[]) ?? [];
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

async function insertMissingGuideAlert(payload: AlertInsertPayload): Promise<boolean> {
  const { error } = await getSupabaseAdmin().from('org_alerts').insert(payload);
  return error === null;
}

function buildBaseAlertPayload({
  trip,
  group,
  urgency,
  message,
}: AlertBuildParams): AlertInsertPayload {
  return {
    organization_id: trip.organization_id,
    trip_id: trip.id,
    category: 'operational',
    urgency,
    title: 'Geen begeleider toegewezen',
    message,
    action_link: `/dashboard/organisator/reizen/${trip.id}/groepen/${group.id}`,
    is_resolved: false,
    resource_id: group.id,
  };
}

async function insertMissingGuideAlertWithFallback(params: AlertBuildParams): Promise<boolean> {
  const basePayload = buildBaseAlertPayload(params);

  const success = await insertMissingGuideAlert(basePayload);
  if (success) {
    return true;
  }

  const fallbackPayload: AlertInsertPayload = { ...basePayload };
  delete fallbackPayload.resource_id;
  return insertMissingGuideAlert(fallbackPayload);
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

  const created = await insertMissingGuideAlertWithFallback({ trip, group, urgency, message });
  if (!created) {
    console.error(
      `[MissingGuides] Failed to create alert for group ${group.id} on trip ${trip.id}`,
    );
    return 'ignored';
  }
  return 'created';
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
    } catch (error: unknown) {
      console.error(
        `[MissingGuides] Error processing group ${group.id} on trip ${trip.id}:`,
        error,
      );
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
    } catch (error: unknown) {
      console.error(`[MissingGuides] Error processing trip ${trip.id}:`, error);
    }
  }

  return { success: true, alertsCreated, alertsSkipped, checked: groupsChecked };
}

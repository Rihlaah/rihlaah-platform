import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { buildDateWindow } from './cron-date-utils';

import type { CheckerResult } from './overdue-payments-checker';

const VISA_CHECK_WINDOW_DAYS = 14;

interface TripRecord {
  id: string;
  trip_name: string;
  start_date: string;
  end_date: string;
  organization_id: string;
  status: string;
}

interface PilgrimRecord {
  id: string;
  first_name: string;
  last_name: string;
  visa_status: string | null;
  visa_expiry_date: string | null;
  organization_id: string;
}

interface TripPilgrimRow {
  pilgrim_id: string;
  pilgrim: PilgrimRecord | null;
}

async function fetchUpcomingTrips(
  todayString: string,
  futureString: string,
): Promise<TripRecord[] | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('id, trip_name, start_date, end_date, organization_id, status')
    .gte('start_date', todayString)
    .lte('start_date', futureString)
    .neq('status', 'cancelled');

  if (error) {
    return null;
  }
  return (data as TripRecord[]) ?? [];
}

async function fetchTripPilgrims(tripId: string): Promise<TripPilgrimRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select(
      `pilgrim_id, pilgrim:pilgrims(id, first_name, last_name, visa_status, visa_expiry_date, organization_id)`,
    )
    .eq('trip_id', tripId);

  if (error) {
    return [];
  }
  return (data as unknown as TripPilgrimRow[]) ?? [];
}

const VISA_STATUS_LABELS: Record<string, string> = {
  'To request': 'Aan te vragen',
  Requested: 'Aangevraagd',
  Expired: 'Verlopen',
  Valid: 'Geldig',
};

export function formatVisaStatusLabel(status: string | null): string {
  if (!status) {
    return 'Leeg';
  }
  return VISA_STATUS_LABELS[status] ?? status;
}

function collectVisaIssues(pilgrim: PilgrimRecord, tripEndDate: string): string[] {
  const issues: string[] = [];

  if (pilgrim.visa_status !== 'Valid') {
    const currentStatusLabel = formatVisaStatusLabel(pilgrim.visa_status);
    issues.push(`Visum status is '${currentStatusLabel}' in plaats van 'Geldig'`);
  }

  if (!pilgrim.visa_expiry_date) {
    issues.push('Visum vervaldatum ontbreekt');
    return issues;
  }

  const visaExpiry = new Date(pilgrim.visa_expiry_date);
  visaExpiry.setHours(0, 0, 0, 0);
  const tripEnd = new Date(tripEndDate);
  tripEnd.setHours(0, 0, 0, 0);

  if (visaExpiry <= tripEnd) {
    issues.push(
      `Visum vervalt op ${pilgrim.visa_expiry_date}, maar reis eindigt op ${tripEndDate}`,
    );
  }

  return issues;
}

async function pilgrimHasVisaDocument(pilgrimId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrim_documents')
    .select('id')
    .eq('pilgrim_id', pilgrimId)
    .eq('document_type', 'visum')
    .limit(1);

  if (error) {
    return true;
  }
  return (data?.length ?? 0) > 0;
}

async function hasExistingVisaAlert(tripId: string, pilgrimId: string): Promise<boolean> {
  const { data } = await getSupabaseAdmin()
    .from('org_alerts')
    .select('id')
    .eq('trip_id', tripId)
    .eq('pilgrim_id', pilgrimId)
    .eq('category', 'documentation')
    .eq('title', 'Visum ontbreekt of ongeldig')
    .eq('is_resolved', false)
    .maybeSingle();

  return data !== null;
}

async function createVisaAlert(
  trip: TripRecord,
  pilgrim: PilgrimRecord,
  issues: string[],
): Promise<boolean> {
  const pilgrimName = `${pilgrim.first_name} ${pilgrim.last_name}`.trim();
  const issuesText = issues.join('; ');

  const { error } = await getSupabaseAdmin()
    .from('org_alerts')
    .insert({
      organization_id: trip.organization_id,
      trip_id: trip.id,
      pilgrim_id: pilgrim.id,
      category: 'documentation',
      urgency: 'high',
      title: 'Visum ontbreekt of ongeldig',
      message: `Voor pelgrim ${pilgrimName} is de visumstatus niet in orde voor reis: ${trip.trip_name}. ${issuesText}`,
      action_link: `/dashboard/organisator/pelgrims/${pilgrim.id}`,
      is_resolved: false,
    });

  if (error) {
    return false;
  }
  return true;
}

async function processPilgrimVisaCheck(
  trip: TripRecord,
  pilgrim: PilgrimRecord,
): Promise<'created' | 'skipped' | 'ignored'> {
  const issues = collectVisaIssues(pilgrim, trip.end_date);

  const hasDocument = await pilgrimHasVisaDocument(pilgrim.id);
  if (!hasDocument) {
    issues.push('Visum document ontbreekt in documenten');
  }

  if (issues.length === 0) {
    return 'ignored';
  }

  const alreadyAlerted = await hasExistingVisaAlert(trip.id, pilgrim.id);
  if (alreadyAlerted) {
    return 'skipped';
  }

  const created = await createVisaAlert(trip, pilgrim, issues);
  return created ? 'created' : 'ignored';
}

async function processTripVisaChecks(
  trip: TripRecord,
): Promise<{ created: number; skipped: number; checked: number }> {
  const tripPilgrims = await fetchTripPilgrims(trip.id);
  if (tripPilgrims.length === 0) {
    return { created: 0, skipped: 0, checked: 0 };
  }

  let created = 0;
  let skipped = 0;

  for (const row of tripPilgrims) {
    const pilgrim = row.pilgrim;
    if (!pilgrim) {
      continue;
    }

    try {
      const outcome = await processPilgrimVisaCheck(trip, pilgrim);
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

  return { created, skipped, checked: tripPilgrims.length };
}

export async function checkVisaRequirements(): Promise<CheckerResult> {
  const { todayString, futureString } = buildDateWindow(VISA_CHECK_WINDOW_DAYS);

  const trips = await fetchUpcomingTrips(todayString, futureString);
  if (trips === null) {
    return { success: false, error: 'Failed to fetch trips', alertsCreated: 0 };
  }
  if (trips.length === 0) {
    return { success: true, alertsCreated: 0, checked: 0 };
  }

  let alertsCreated = 0;
  let alertsSkipped = 0;
  let pilgrimsChecked = 0;

  for (const trip of trips) {
    try {
      const { created, skipped, checked } = await processTripVisaChecks(trip);
      alertsCreated += created;
      alertsSkipped += skipped;
      pilgrimsChecked += checked;
    } catch {
      // intentionally ignored
    }
  }

  return { success: true, alertsCreated, alertsSkipped, checked: pilgrimsChecked };
}

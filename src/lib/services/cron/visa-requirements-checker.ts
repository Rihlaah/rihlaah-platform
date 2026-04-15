import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { buildDateWindow } from './cron-date-utils';

import type { CheckerResult } from './overdue-payments-checker';

const VISA_CHECK_WINDOW_DAYS = 14;

interface TripRecord {
  id: string;
  reisnaam: string;
  startdatum: string;
  einddatum: string;
  organisatie_id: string;
  status: string;
}

interface PilgrimRecord {
  id: string;
  voornaam: string;
  achternaam: string;
  visum_status: string | null;
  visum_vervaldatum: string | null;
  organisatie_id: string;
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
    .select('id, reisnaam, startdatum, einddatum, organisatie_id, status')
    .gte('startdatum', todayString)
    .lte('startdatum', futureString)
    .neq('status', 'geannuleerd');

  if (error) {
    console.error('[VisaRequirements] Error fetching trips:', error);
    return null;
  }
  return (data as TripRecord[]) ?? [];
}

async function fetchTripPilgrims(tripId: string): Promise<TripPilgrimRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select(
      `pilgrim_id, pilgrim:pilgrims(id, voornaam, achternaam, visum_status, visum_vervaldatum, organisatie_id)`,
    )
    .eq('trip_id', tripId);

  if (error) {
    console.error(`[VisaRequirements] Error fetching pilgrims for trip ${tripId}:`, error);
    return [];
  }
  return (data as unknown as TripPilgrimRow[]) ?? [];
}

function collectVisaIssues(pilgrim: PilgrimRecord, tripEinddatum: string): string[] {
  const issues: string[] = [];

  if (pilgrim.visum_status !== 'Geldig') {
    issues.push(`Visumstatus is '${pilgrim.visum_status}' in plaats van 'Geldig'`);
  }

  if (!pilgrim.visum_vervaldatum) {
    issues.push('Visum vervaldatum ontbreekt');
    return issues;
  }

  const visaExpiry = new Date(pilgrim.visum_vervaldatum);
  visaExpiry.setHours(0, 0, 0, 0);
  const tripEnd = new Date(tripEinddatum);
  tripEnd.setHours(0, 0, 0, 0);

  if (visaExpiry <= tripEnd) {
    issues.push(
      `Visum vervalt op ${pilgrim.visum_vervaldatum}, maar reis eindigt op ${tripEinddatum}`,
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
    console.error(`[VisaRequirements] Error checking documents for pilgrim ${pilgrimId}:`, error);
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
    .eq('category', 'documentatie')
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
  const pilgrimName = `${pilgrim.voornaam} ${pilgrim.achternaam}`.trim();
  const issuesText = issues.join('; ');

  const { error } = await getSupabaseAdmin()
    .from('org_alerts')
    .insert({
      organisatie_id: trip.organisatie_id,
      trip_id: trip.id,
      pilgrim_id: pilgrim.id,
      category: 'documentatie',
      urgency: 'hoog',
      title: 'Visum ontbreekt of ongeldig',
      message: `Voor pelgrim ${pilgrimName} is de visumstatus niet in orde voor reis: ${trip.reisnaam}. ${issuesText}`,
      action_link: `/dashboard/organisator/pelgrims/${pilgrim.id}`,
      is_resolved: false,
    });

  if (error) {
    console.error(
      `[VisaRequirements] Error creating alert for pilgrim ${pilgrim.id} on trip ${trip.id}:`,
      error,
    );
    return false;
  }
  return true;
}

async function processPilgrimVisaCheck(
  trip: TripRecord,
  pilgrim: PilgrimRecord,
): Promise<'created' | 'skipped' | 'ignored'> {
  const issues = collectVisaIssues(pilgrim, trip.einddatum);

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
    } catch (error: unknown) {
      console.error(
        `[VisaRequirements] Error processing pilgrim ${pilgrim.id} on trip ${trip.id}:`,
        error,
      );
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
    } catch (error: unknown) {
      console.error(`[VisaRequirements] Error processing trip ${trip.id}:`, error);
    }
  }

  return { success: true, alertsCreated, alertsSkipped, checked: pilgrimsChecked };
}

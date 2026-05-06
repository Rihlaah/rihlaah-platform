import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { buildDateWindow } from './cron-date-utils';

import type { CheckerResult } from './overdue-payments-checker';

const PASSPORT_CHECK_WINDOW_DAYS = 14;
const PASSPORT_VALIDITY_MONTHS_AFTER_TRIP = 6;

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
  passport_expiry_date: string | null;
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
    console.error('[PassportValidity] Error fetching trips:', error);
    return null;
  }
  return (data as TripRecord[]) ?? [];
}

async function fetchTripPilgrims(tripId: string): Promise<TripPilgrimRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select(
      `pilgrim_id, pilgrim:pilgrims(id, first_name, last_name, passport_expiry_date, organization_id)`,
    )
    .eq('trip_id', tripId);

  if (error) {
    console.error(`[PassportValidity] Error fetching pilgrims for trip ${tripId}:`, error);
    return [];
  }
  return (data as unknown as TripPilgrimRow[]) ?? [];
}

function buildRequiredPassportExpiry(tripEndDate: string): Date {
  const tripEnd = new Date(tripEndDate);
  tripEnd.setHours(0, 0, 0, 0);
  const required = new Date(tripEnd);
  required.setMonth(required.getMonth() + PASSPORT_VALIDITY_MONTHS_AFTER_TRIP);
  return required;
}

function collectPassportIssues(pilgrim: PilgrimRecord, requiredPassportExpiry: Date): string[] {
  const issues: string[] = [];

  if (!pilgrim.passport_expiry_date) {
    issues.push('Paspoort vervaldatum ontbreekt');
    return issues;
  }

  const passportExpiry = new Date(pilgrim.passport_expiry_date);
  passportExpiry.setHours(0, 0, 0, 0);

  if (passportExpiry <= requiredPassportExpiry) {
    issues.push(
      `Paspoort vervalt op ${pilgrim.passport_expiry_date}, maar moet minimaal 6 maanden na reis einde (${requiredPassportExpiry.toISOString().split('T')[0]}) geldig zijn`,
    );
  }

  return issues;
}

async function pilgrimHasPassportDocument(pilgrimId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrim_documents')
    .select('id')
    .eq('pilgrim_id', pilgrimId)
    .eq('document_type', 'passport')
    .limit(1);

  if (error) {
    console.error(`[PassportValidity] Error checking documents for pilgrim ${pilgrimId}:`, error);
    return true;
  }
  return (data?.length ?? 0) > 0;
}

async function hasExistingPassportAlert(tripId: string, pilgrimId: string): Promise<boolean> {
  const { data } = await getSupabaseAdmin()
    .from('org_alerts')
    .select('id')
    .eq('trip_id', tripId)
    .eq('pilgrim_id', pilgrimId)
    .eq('category', 'documentation')
    .eq('title', 'Paspoort probleem')
    .eq('is_resolved', false)
    .maybeSingle();

  return data !== null;
}

async function createPassportAlert(trip: TripRecord, pilgrim: PilgrimRecord): Promise<boolean> {
  const pilgrimName = `${pilgrim.first_name} ${pilgrim.last_name}`.trim();

  const { error } = await getSupabaseAdmin()
    .from('org_alerts')
    .insert({
      organization_id: trip.organization_id,
      trip_id: trip.id,
      pilgrim_id: pilgrim.id,
      category: 'documentation',
      urgency: 'high',
      title: 'Paspoort probleem',
      message: `Voor pelgrim ${pilgrimName} verloopt het paspoort binnen 6 maanden na reis of het document ontbreekt.`,
      action_link: `/dashboard/organisator/pelgrims/${pilgrim.id}`,
      is_resolved: false,
    });

  if (error) {
    console.error(
      `[PassportValidity] Error creating alert for pilgrim ${pilgrim.id} on trip ${trip.id}:`,
      error,
    );
    return false;
  }
  return true;
}

async function processPilgrimPassportCheck(
  trip: TripRecord,
  pilgrim: PilgrimRecord,
  requiredPassportExpiry: Date,
): Promise<'created' | 'skipped' | 'ignored'> {
  const issues = collectPassportIssues(pilgrim, requiredPassportExpiry);

  const hasDocument = await pilgrimHasPassportDocument(pilgrim.id);
  if (!hasDocument) {
    issues.push('Paspoort document ontbreekt in documenten');
  }

  if (issues.length === 0) {
    return 'ignored';
  }

  const alreadyAlerted = await hasExistingPassportAlert(trip.id, pilgrim.id);
  if (alreadyAlerted) {
    return 'skipped';
  }

  const created = await createPassportAlert(trip, pilgrim);
  return created ? 'created' : 'ignored';
}

async function processTripPassportChecks(
  trip: TripRecord,
): Promise<{ created: number; skipped: number; checked: number }> {
  const tripPilgrims = await fetchTripPilgrims(trip.id);
  if (tripPilgrims.length === 0) {
    return { created: 0, skipped: 0, checked: 0 };
  }

  const requiredPassportExpiry = buildRequiredPassportExpiry(trip.end_date);

  let created = 0;
  let skipped = 0;

  for (const row of tripPilgrims) {
    const pilgrim = row.pilgrim;
    if (!pilgrim) {
      continue;
    }

    try {
      const outcome = await processPilgrimPassportCheck(trip, pilgrim, requiredPassportExpiry);
      if (outcome === 'created') {
        created++;
      }
      if (outcome === 'skipped') {
        skipped++;
      }
    } catch (error: unknown) {
      console.error(
        `[PassportValidity] Error processing pilgrim ${pilgrim.id} on trip ${trip.id}:`,
        error,
      );
    }
  }

  return { created, skipped, checked: tripPilgrims.length };
}

export async function checkPassportValidity(): Promise<CheckerResult> {
  const { todayString, futureString } = buildDateWindow(PASSPORT_CHECK_WINDOW_DAYS);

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
      const { created, skipped, checked } = await processTripPassportChecks(trip);
      alertsCreated += created;
      alertsSkipped += skipped;
      pilgrimsChecked += checked;
    } catch (error: unknown) {
      console.error(`[PassportValidity] Error processing trip ${trip.id}:`, error);
    }
  }

  return { success: true, alertsCreated, alertsSkipped, checked: pilgrimsChecked };
}

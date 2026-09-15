import { sendPassportUpdateLink } from '@/lib/services/pilgrim/passport-update-link-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { buildDateWindow } from './cron-date-utils';

import type { CheckerResult } from './overdue-payments-checker';

export interface PassportCheckerResult extends CheckerResult {
  linksSent?: number;
  linksSkipped?: number;
}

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
    return false;
  }
  return true;
}

interface LinkOutcome {
  linkSent: boolean;
  linkSkipped: boolean;
}

interface PilgrimCheckOutcome extends LinkOutcome {
  alert: 'created' | 'skipped' | 'ignored';
}

const NO_LINK: LinkOutcome = { linkSent: false, linkSkipped: false };

// The self-service link is only useful when the expiry date itself is the
// problem; a missing passport document cannot be fixed by updating the date.
export async function trySendPassportUpdateLink(
  pilgrimId: string,
  tripId: string,
): Promise<LinkOutcome> {
  try {
    const outcome = await sendPassportUpdateLink({ pilgrimId, tripId, reuseActiveToken: true });
    return { linkSent: outcome.sent, linkSkipped: !outcome.sent };
  } catch (error) {
    console.error('[passport-validity-checker] passport update link failed:', error);
    return { linkSent: false, linkSkipped: true };
  }
}

async function resolvePassportAlert(
  trip: TripRecord,
  pilgrim: PilgrimRecord,
): Promise<'created' | 'skipped' | 'ignored'> {
  const alreadyAlerted = await hasExistingPassportAlert(trip.id, pilgrim.id);
  if (alreadyAlerted) {
    return 'skipped';
  }

  const created = await createPassportAlert(trip, pilgrim);
  return created ? 'created' : 'ignored';
}

async function processPilgrimPassportCheck(
  trip: TripRecord,
  pilgrim: PilgrimRecord,
  requiredPassportExpiry: Date,
): Promise<PilgrimCheckOutcome> {
  const expiryIssues = collectPassportIssues(pilgrim, requiredPassportExpiry);
  const issues = [...expiryIssues];

  const hasDocument = await pilgrimHasPassportDocument(pilgrim.id);
  if (!hasDocument) {
    issues.push('Paspoort document ontbreekt in documenten');
  }

  if (issues.length === 0) {
    return { alert: 'ignored', ...NO_LINK };
  }

  const alert = await resolvePassportAlert(trip, pilgrim);
  const link =
    expiryIssues.length > 0 ? await trySendPassportUpdateLink(pilgrim.id, trip.id) : NO_LINK;
  return { alert, ...link };
}

interface TripCheckTotals {
  created: number;
  skipped: number;
  checked: number;
  linksSent: number;
  linksSkipped: number;
}

function emptyTripTotals(checked: number): TripCheckTotals {
  return { created: 0, skipped: 0, checked, linksSent: 0, linksSkipped: 0 };
}

function addOutcome(totals: TripCheckTotals, outcome: PilgrimCheckOutcome): void {
  if (outcome.alert === 'created') {
    totals.created++;
  }
  if (outcome.alert === 'skipped') {
    totals.skipped++;
  }
  if (outcome.linkSent) {
    totals.linksSent++;
  }
  if (outcome.linkSkipped) {
    totals.linksSkipped++;
  }
}

async function accumulatePilgrimCheck(params: {
  trip: TripRecord;
  pilgrim: PilgrimRecord;
  requiredPassportExpiry: Date;
  totals: TripCheckTotals;
}): Promise<void> {
  try {
    const outcome = await processPilgrimPassportCheck(
      params.trip,
      params.pilgrim,
      params.requiredPassportExpiry,
    );
    addOutcome(params.totals, outcome);
  } catch {
    // intentionally ignored
  }
}

async function processTripPassportChecks(trip: TripRecord): Promise<TripCheckTotals> {
  const tripPilgrims = await fetchTripPilgrims(trip.id);
  const totals = emptyTripTotals(tripPilgrims.length);
  if (tripPilgrims.length === 0) {
    return totals;
  }

  const requiredPassportExpiry = buildRequiredPassportExpiry(trip.end_date);

  for (const row of tripPilgrims) {
    if (!row.pilgrim) {
      continue;
    }
    await accumulatePilgrimCheck({ trip, pilgrim: row.pilgrim, requiredPassportExpiry, totals });
  }

  return totals;
}

function mergeTotals(totals: TripCheckTotals, partial: TripCheckTotals): void {
  totals.created += partial.created;
  totals.skipped += partial.skipped;
  totals.checked += partial.checked;
  totals.linksSent += partial.linksSent;
  totals.linksSkipped += partial.linksSkipped;
}

async function accumulateTripTotals(trips: TripRecord[]): Promise<TripCheckTotals> {
  const totals = emptyTripTotals(0);

  for (const trip of trips) {
    try {
      mergeTotals(totals, await processTripPassportChecks(trip));
    } catch {
      // intentionally ignored
    }
  }

  return totals;
}

function buildPassportCheckerResult(totals: TripCheckTotals): PassportCheckerResult {
  return {
    success: true,
    alertsCreated: totals.created,
    alertsSkipped: totals.skipped,
    checked: totals.checked,
    linksSent: totals.linksSent,
    linksSkipped: totals.linksSkipped,
  };
}

export async function checkPassportValidity(): Promise<PassportCheckerResult> {
  const { todayString, futureString } = buildDateWindow(PASSPORT_CHECK_WINDOW_DAYS);

  const trips = await fetchUpcomingTrips(todayString, futureString);
  if (trips === null) {
    return { success: false, error: 'Failed to fetch trips', alertsCreated: 0 };
  }
  if (trips.length === 0) {
    return { success: true, alertsCreated: 0, checked: 0, linksSent: 0, linksSkipped: 0 };
  }

  return buildPassportCheckerResult(await accumulateTripTotals(trips));
}

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { SupabaseClient } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AlertContext {
  organizationId: string;
  tripId: string | null;
  bookingId: string;
}

interface WheelchairPilgrim {
  first_name?: string | null;
  last_name?: string | null;
  wheelchair_usage?: boolean;
}

interface PassportCheckPilgrim {
  pilgrim_id: string;
  first_name?: string | null;
  last_name?: string | null;
}

interface TripDates {
  id: string;
  trip_name?: string | null;
  end_date?: string | null;
}

const MONTHS_AFTER_TRIP_END = 6;

// ---------------------------------------------------------------------------
// Wheelchair alert
// ---------------------------------------------------------------------------

function buildWheelchairNames(pilgrims: WheelchairPilgrim[]): string {
  return pilgrims
    .map((pilgrim) => `${pilgrim.first_name ?? ''} ${pilgrim.last_name ?? ''}`.trim())
    .join(', ');
}

export async function createWheelchairAlert(
  context: AlertContext,
  pilgrims: WheelchairPilgrim[],
): Promise<void> {
  const wheelchairPilgrims = pilgrims.filter((pilgrim) => pilgrim.wheelchair_usage);
  if (wheelchairPilgrims.length === 0) {
    return;
  }

  const names = buildWheelchairNames(wheelchairPilgrims);
  const supabase = getSupabaseAdmin();

  await supabase.from('org_alerts').insert({
    organization_id: context.organizationId,
    trip_id: context.tripId,
    booking_id: context.bookingId,
    category: 'operational',
    urgency: 'medium',
    title: 'Speciale zorg: Rolstoel',
    message: `Rolstoel nodig voor: ${names}. Regel assistentie op locatie.`,
    action_link: `/dashboard/organisator/boekingen/${context.bookingId}`,
    is_resolved: false,
  });
}

// ---------------------------------------------------------------------------
// Passport early warning
// ---------------------------------------------------------------------------

function calculateRequiredExpiryDate(tripEndDate: string): Date {
  const endDate = new Date(tripEndDate);
  endDate.setHours(0, 0, 0, 0);
  endDate.setMonth(endDate.getMonth() + MONTHS_AFTER_TRIP_END);
  return endDate;
}

function isPassportExpiringTooSoon(passportExpiryDate: string, requiredExpiryDate: Date): boolean {
  const expiry = new Date(passportExpiryDate);
  expiry.setHours(0, 0, 0, 0);
  return expiry <= requiredExpiryDate;
}

interface PilgrimPassportData {
  passport_expiry_date: string | null;
  first_name: string | null;
  last_name: string | null;
}

async function fetchPilgrimPassportData(
  supabase: SupabaseClient,
  pilgrimId: string,
): Promise<PilgrimPassportData | null> {
  const { data, error } = await supabase
    .from('pilgrims')
    .select('passport_expiry_date, first_name, last_name')
    .eq('id', pilgrimId)
    .single();

  if (error) {
    console.error('[completion-alerts] Error fetching pilgrim passport data:', error);
    return null;
  }

  return data as PilgrimPassportData;
}

function resolvePilgrimName(
  pilgrimData: PilgrimPassportData,
  fallback: PassportCheckPilgrim,
): string {
  return `${pilgrimData.first_name || fallback.first_name || ''} ${pilgrimData.last_name || fallback.last_name || ''}`.trim();
}

interface PassportAlertParams {
  supabase: SupabaseClient;
  context: AlertContext;
  pilgrimId: string;
  pilgrimName: string;
  tripName: string;
}

async function insertPassportAlert(params: PassportAlertParams): Promise<void> {
  await params.supabase.from('org_alerts').insert({
    organization_id: params.context.organizationId,
    trip_id: params.context.tripId,
    booking_id: params.context.bookingId,
    pilgrim_id: params.pilgrimId,
    category: 'documentation',
    urgency: 'high',
    title: 'Paspoort risico (Early Warning)',
    message: `Pelgrim ${params.pilgrimName} heeft zojuist gegevens ingevuld. Het paspoort verloopt echter binnen 6 maanden na terugkomst van reis: ${params.tripName}.`,
    action_link: `/dashboard/organisator/pelgrims/${params.pilgrimId}`,
    is_resolved: false,
  });
}

export async function checkPassportEarlyWarning(
  context: AlertContext,
  pilgrim: PassportCheckPilgrim,
  trip: TripDates,
): Promise<void> {
  if (!trip.end_date) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const pilgrimData = await fetchPilgrimPassportData(supabase, pilgrim.pilgrim_id);
  if (!pilgrimData?.passport_expiry_date) {
    return;
  }

  const requiredExpiry = calculateRequiredExpiryDate(trip.end_date);
  if (!isPassportExpiringTooSoon(pilgrimData.passport_expiry_date, requiredExpiry)) {
    return;
  }

  const pilgrimName = resolvePilgrimName(pilgrimData, pilgrim);
  const tripName = trip.trip_name || 'uw reis';
  await insertPassportAlert({
    supabase,
    context,
    pilgrimId: pilgrim.pilgrim_id,
    pilgrimName,
    tripName,
  });
}

// ---------------------------------------------------------------------------
// Visa application alert
// ---------------------------------------------------------------------------

async function fetchPilgrimFullName(
  supabase: SupabaseClient,
  pilgrim: PassportCheckPilgrim,
): Promise<string> {
  const { data, error } = await supabase
    .from('pilgrims')
    .select('first_name, last_name')
    .eq('id', pilgrim.pilgrim_id)
    .single();

  if (error || !data) {
    return `${pilgrim.first_name || ''} ${pilgrim.last_name || ''}`.trim();
  }

  return `${data.first_name || ''} ${data.last_name || ''}`.trim();
}

export async function createVisaApplicationAlert(
  context: AlertContext,
  pilgrim: PassportCheckPilgrim,
): Promise<void> {
  const supabase = getSupabaseAdmin();

  const fullName = await fetchPilgrimFullName(supabase, pilgrim);

  if (!fullName) {
    return;
  }

  await supabase.from('org_alerts').insert({
    organization_id: context.organizationId,
    trip_id: context.tripId,
    booking_id: context.bookingId,
    pilgrim_id: pilgrim.pilgrim_id,
    category: 'operational',
    urgency: 'medium',
    title: 'Visum aanvraag starten',
    message: `Gegevens compleet voor pelgrim ${fullName}. Start de visumprocedure.`,
    action_link: `/dashboard/organisator/pelgrims/${pilgrim.pilgrim_id}`,
    is_resolved: false,
  });
}

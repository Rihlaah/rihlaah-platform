import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { SupabaseClient } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AlertContext {
  organisationId: string;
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
  reisnaam?: string | null;
  einddatum?: string | null;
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
    organisatie_id: context.organisationId,
    trip_id: context.tripId,
    booking_id: context.bookingId,
    category: 'operationeel',
    urgency: 'middel',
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
  paspoort_vervaldatum: string | null;
  voornaam: string | null;
  achternaam: string | null;
}

async function fetchPilgrimPassportData(
  supabase: SupabaseClient,
  pilgrimId: string,
): Promise<PilgrimPassportData | null> {
  const { data, error } = await supabase
    .from('pilgrims')
    .select('paspoort_vervaldatum, voornaam, achternaam')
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
  return `${pilgrimData.voornaam || fallback.first_name || ''} ${pilgrimData.achternaam || fallback.last_name || ''}`.trim();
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
    organisatie_id: params.context.organisationId,
    trip_id: params.context.tripId,
    booking_id: params.context.bookingId,
    pilgrim_id: params.pilgrimId,
    category: 'documentatie',
    urgency: 'hoog',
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
  if (!trip.einddatum) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const pilgrimData = await fetchPilgrimPassportData(supabase, pilgrim.pilgrim_id);
  if (!pilgrimData?.paspoort_vervaldatum) {
    return;
  }

  const requiredExpiry = calculateRequiredExpiryDate(trip.einddatum);
  if (!isPassportExpiringTooSoon(pilgrimData.paspoort_vervaldatum, requiredExpiry)) {
    return;
  }

  const pilgrimName = resolvePilgrimName(pilgrimData, pilgrim);
  const tripName = trip.reisnaam || 'uw reis';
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
    .select('voornaam, achternaam')
    .eq('id', pilgrim.pilgrim_id)
    .single();

  if (error || !data) {
    return `${pilgrim.first_name || ''} ${pilgrim.last_name || ''}`.trim();
  }

  return `${data.voornaam || ''} ${data.achternaam || ''}`.trim();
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
    organisatie_id: context.organisationId,
    trip_id: context.tripId,
    booking_id: context.bookingId,
    pilgrim_id: pilgrim.pilgrim_id,
    category: 'operationeel',
    urgency: 'middel',
    title: 'Visum aanvraag starten',
    message: `Gegevens compleet voor pelgrim ${fullName}. Start de visumprocedure.`,
    action_link: `/dashboard/organisator/pelgrims/${pilgrim.pilgrim_id}`,
    is_resolved: false,
  });
}

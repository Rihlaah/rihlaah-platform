import { subscriptionPlanService } from '@/lib/repositories/subscription-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { guardOrganisatorOrAdmin, isOrganisatorFromDifferentOrg } from './trip-auth-guard';

import type { Trip } from '@/lib/types';
import type { TripFormDataInput } from '@/lib/validations/trip.schema';

export interface TripLimitError {
  code: 'TRIP_LIMIT_REACHED';
  maxActieveReizen: number;
  message: string;
}

export interface CreateTripResult {
  trip?: Trip;
  limitError?: TripLimitError;
  authError?: string;
  authStatus?: number;
  validationError?: string;
}

interface TripDefaultSettings {
  max_groepsgrootte: number;
  reis_publiceren_op_site: boolean;
  pushbericht_reisschema_wijziging: boolean;
  toon_reisschema_dagen_voor_vertrek: number;
  stuur_survey_dagen_na_reis: number;
  auto_deactiveer_pelgrims_dagen_na_reis: number;
}

const DEFAULT_TRIP_SETTINGS: TripDefaultSettings = {
  max_groepsgrootte: 15,
  reis_publiceren_op_site: true,
  pushbericht_reisschema_wijziging: true,
  toon_reisschema_dagen_voor_vertrek: 7,
  stuur_survey_dagen_na_reis: 1,
  auto_deactiveer_pelgrims_dagen_na_reis: 14,
};

const REISCODE_PREFIX = 'UMR';
const MAX_REISCODE_ATTEMPTS = 3;
const DUPLICATE_REISCODE_ERROR =
  'duplicate key value violates unique constraint "trips_reiscode_key"';
const DEFAULT_AUTO_DEACTIVATE_DAYS = 14;
const REISCODE_RANDOM_BASE = 36;
const REISCODE_RANDOM_START = 2;
const REISCODE_RANDOM_END = 8;

async function fetchOrCreateTripSettings(organisatieId: string): Promise<TripDefaultSettings> {
  const { data: settings, error } = await getSupabaseAdmin()
    .from('trip_settings')
    .select('*')
    .eq('organisatie_id', organisatieId)
    .single();

  if (!error && settings) {
    return {
      max_groepsgrootte: settings.max_groepsgrootte,
      reis_publiceren_op_site: true,
      pushbericht_reisschema_wijziging: settings.pushbericht_reisschema_wijziging,
      toon_reisschema_dagen_voor_vertrek: settings.toon_reisschema_dagen_voor_vertrek,
      stuur_survey_dagen_na_reis: settings.stuur_survey_dagen_na_reis,
      auto_deactiveer_pelgrims_dagen_na_reis:
        settings.auto_deactiveer_pelgrims_dagen_na_reis ?? DEFAULT_AUTO_DEACTIVATE_DAYS,
    };
  }

  if (error?.code === 'PGRST116') {
    return createDefaultTripSettings(organisatieId);
  }

  return DEFAULT_TRIP_SETTINGS;
}

async function createDefaultTripSettings(organisatieId: string): Promise<TripDefaultSettings> {
  const { data: newSettings } = await getSupabaseAdmin()
    .from('trip_settings')
    .insert({
      organisatie_id: organisatieId,
      max_groepsgrootte: DEFAULT_TRIP_SETTINGS.max_groepsgrootte,
      pushbericht_reisschema_wijziging: DEFAULT_TRIP_SETTINGS.pushbericht_reisschema_wijziging,
      toon_reisschema_dagen_voor_vertrek: DEFAULT_TRIP_SETTINGS.toon_reisschema_dagen_voor_vertrek,
      stuur_survey_dagen_na_reis: DEFAULT_TRIP_SETTINGS.stuur_survey_dagen_na_reis,
      auto_deactiveer_pelgrims_dagen_na_reis:
        DEFAULT_TRIP_SETTINGS.auto_deactiveer_pelgrims_dagen_na_reis,
    })
    .select()
    .single();

  if (!newSettings) {
    return DEFAULT_TRIP_SETTINGS;
  }

  return {
    max_groepsgrootte: newSettings.max_groepsgrootte,
    reis_publiceren_op_site: true,
    pushbericht_reisschema_wijziging: newSettings.pushbericht_reisschema_wijziging,
    toon_reisschema_dagen_voor_vertrek: newSettings.toon_reisschema_dagen_voor_vertrek,
    stuur_survey_dagen_na_reis: newSettings.stuur_survey_dagen_na_reis,
    auto_deactiveer_pelgrims_dagen_na_reis:
      newSettings.auto_deactiveer_pelgrims_dagen_na_reis ?? DEFAULT_AUTO_DEACTIVATE_DAYS,
  };
}

async function checkTripLimitForOrganisatie(organisatieId: string): Promise<TripLimitError | null> {
  const { count, error: countError } = await getSupabaseAdmin()
    .from('trips')
    .select('id', { count: 'exact', head: true })
    .eq('organisatie_id', organisatieId)
    .in('status', ['op_reis', 'gepland']);

  if (countError) {
    return null;
  }

  const activeTripsCount = count ?? 0;

  try {
    const limits = await subscriptionPlanService.getLimitsForOrganisatie(organisatieId);

    if (!limits) {
      return {
        code: 'TRIP_LIMIT_REACHED',
        maxActieveReizen: 0,
        message: 'Geen actief abonnementsplan gevonden. Neem contact op met uw accountmanager.',
      };
    }

    if (limits.maxActieveReizen !== -1 && activeTripsCount >= limits.maxActieveReizen) {
      return {
        code: 'TRIP_LIMIT_REACHED',
        maxActieveReizen: limits.maxActieveReizen,
        message: `Het maximum van ${limits.maxActieveReizen} actieve reizen is bereikt. Nieuwe reizen kunnen niet worden aangemaakt. Neem contact op met uw accountmanager om uw licentie aan te passen.`,
      };
    }
  } catch {
    return null;
  }

  return null;
}

function generateUniqueReiscode(): string {
  const now = new Date();
  const randomSuffix = Math.random()
    .toString(REISCODE_RANDOM_BASE)
    .substring(REISCODE_RANDOM_START, REISCODE_RANDOM_END)
    .toUpperCase();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${REISCODE_PREFIX}${now.getFullYear()}${month}${day}${randomSuffix}`;
}

async function insertTripWithRetry(
  tripData: Record<string, unknown>,
  initialReiscode: string,
): Promise<Trip> {
  let reiscode = initialReiscode;
  let attempts = 0;

  while (attempts < MAX_REISCODE_ATTEMPTS) {
    const { data, error } = await getSupabaseAdmin()
      .from('trips')
      .insert({ ...tripData, reiscode })
      .select()
      .single();

    if (!error) {
      return data as Trip;
    }

    const isDuplicateReiscode = error.message?.includes(DUPLICATE_REISCODE_ERROR);

    if (isDuplicateReiscode && attempts + 1 < MAX_REISCODE_ATTEMPTS) {
      attempts++;
      reiscode = generateUniqueReiscode();
      continue;
    }

    throw new Error(`Database error: ${error.message}`);
  }

  throw new Error('Failed to create trip after multiple attempts');
}

export async function createTrip(params: {
  authHeader: string | null;
  organisatieId: string;
  formData: TripFormDataInput;
}): Promise<CreateTripResult> {
  const { authHeader, organisatieId, formData } = params;

  const authResult = await guardOrganisatorOrAdmin(authHeader);
  if (!authResult.user) {
    return { authError: authResult.error ?? 'Unauthorized', authStatus: authResult.status };
  }

  if (
    isOrganisatorFromDifferentOrg(
      authResult.user.role,
      authResult.user.organisatieId,
      organisatieId,
    )
  ) {
    return {
      authError: 'Forbidden - Cannot create trips for other organisations',
      authStatus: 403,
    };
  }

  const limitError = await checkTripLimitForOrganisatie(organisatieId);
  if (limitError) {
    return { limitError };
  }

  const defaultSettings = await fetchOrCreateTripSettings(organisatieId);

  const tripData = {
    organisatie_id: organisatieId,
    reisnaam: formData.reisnaam,
    reiscode: formData.reiscode,
    aantal_dagen: formData.aantal_dagen,
    status: formData.status || 'gepland',
    startdatum: formData.startdatum,
    einddatum: formData.einddatum,
    beschrijving: formData.beschrijving || null,
    begeleider_id: formData.begeleider_id || null,
    ...defaultSettings,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const trip = await insertTripWithRetry(tripData, formData.reiscode);
  return { trip };
}

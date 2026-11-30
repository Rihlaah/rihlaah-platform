import { DEFAULT_PAYMENT_REMINDER_DAYS } from '@/lib/helpers/payment-reminder-days';
import { isTripEndDateInPast } from '@/lib/helpers/trip-archive';
import { countNonArchivedTrips } from '@/lib/helpers/trip-utils';
import { subscriptionPlanService } from '@/lib/repositories/subscription-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { guardOrganizer, isOrganizerFromDifferentOrg } from './trip-auth-guard';
import {
  TRIP_END_DATE_IN_PAST_MESSAGE,
  TRIP_GUIDE_NOT_FOUND_MESSAGE,
  TRIP_NAME_ALREADY_EXISTS_MESSAGE,
} from './trip-refusals';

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
  /** HTTP status for `validationError`; the route defaults to 400. */
  validationStatus?: number;
}

interface TripDefaultSettings {
  max_group_size: number;
  publish_trip_on_site: boolean;
  notify_on_schedule_change: boolean;
  show_schedule_days_before_departure: number;
  send_survey_days_after_trip: number;
  auto_deactivate_pilgrims_days_after_trip: number;
  payment_reminder_days_before_departure: number;
}

const DEFAULT_TRIP_SETTINGS: TripDefaultSettings = {
  max_group_size: 15,
  publish_trip_on_site: true,
  notify_on_schedule_change: true,
  show_schedule_days_before_departure: 7,
  send_survey_days_after_trip: 1,
  auto_deactivate_pilgrims_days_after_trip: 14,
  payment_reminder_days_before_departure: DEFAULT_PAYMENT_REMINDER_DAYS,
};

const REISCODE_PREFIX = 'UMR';
const MAX_REISCODE_ATTEMPTS = 3;
const DUPLICATE_REISCODE_ERROR =
  'duplicate key value violates unique constraint "trips_trip_code_key"';
const UNIQUE_VIOLATION_CODE = '23505';
// `trips_slug_key` is the old global constraint, the other the per-organisation
// one (card #662); the platform must work before and after that migration.
const SLUG_CONSTRAINT_NAMES = ['trips_slug_key', 'trips_organization_id_slug_key'];
const HTTP_CONFLICT = 409;
const DEFAULT_AUTO_DEACTIVATE_DAYS = 14;
const REISCODE_RANDOM_BASE = 36;
const REISCODE_RANDOM_START = 2;
const REISCODE_RANDOM_END = 8;

async function fetchOrCreateTripSettings(organizationId: string): Promise<TripDefaultSettings> {
  const { data: settings, error } = await getSupabaseAdmin()
    .from('trip_settings')
    .select('*')
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (!error && settings) {
    return {
      max_group_size: settings.max_group_size,
      publish_trip_on_site: true,
      notify_on_schedule_change: settings.notify_on_schedule_change,
      show_schedule_days_before_departure: settings.show_schedule_days_before_departure,
      send_survey_days_after_trip: settings.send_survey_days_after_trip,
      auto_deactivate_pilgrims_days_after_trip:
        settings.auto_deactivate_pilgrims_days_after_trip ?? DEFAULT_AUTO_DEACTIVATE_DAYS,
      payment_reminder_days_before_departure:
        settings.payment_reminder_days_before_departure ?? DEFAULT_PAYMENT_REMINDER_DAYS,
    };
  }

  if (!error) {
    return createDefaultTripSettings(organizationId);
  }

  return DEFAULT_TRIP_SETTINGS;
}

async function createDefaultTripSettings(organizationId: string): Promise<TripDefaultSettings> {
  const { data: newSettings } = await getSupabaseAdmin()
    .from('trip_settings')
    .insert({
      organization_id: organizationId,
      max_group_size: DEFAULT_TRIP_SETTINGS.max_group_size,
      notify_on_schedule_change: DEFAULT_TRIP_SETTINGS.notify_on_schedule_change,
      show_schedule_days_before_departure:
        DEFAULT_TRIP_SETTINGS.show_schedule_days_before_departure,
      send_survey_days_after_trip: DEFAULT_TRIP_SETTINGS.send_survey_days_after_trip,
      auto_deactivate_pilgrims_days_after_trip:
        DEFAULT_TRIP_SETTINGS.auto_deactivate_pilgrims_days_after_trip,
      payment_reminder_days_before_departure:
        DEFAULT_TRIP_SETTINGS.payment_reminder_days_before_departure,
    })
    .select()
    .single();

  if (!newSettings) {
    return DEFAULT_TRIP_SETTINGS;
  }

  return {
    max_group_size: newSettings.max_group_size,
    publish_trip_on_site: true,
    notify_on_schedule_change: newSettings.notify_on_schedule_change,
    show_schedule_days_before_departure: newSettings.show_schedule_days_before_departure,
    send_survey_days_after_trip: newSettings.send_survey_days_after_trip,
    auto_deactivate_pilgrims_days_after_trip:
      newSettings.auto_deactivate_pilgrims_days_after_trip ?? DEFAULT_AUTO_DEACTIVATE_DAYS,
    payment_reminder_days_before_departure:
      newSettings.payment_reminder_days_before_departure ?? DEFAULT_PAYMENT_REMINDER_DAYS,
  };
}

async function checkTripLimitForOrganization(
  organizationId: string,
): Promise<TripLimitError | null> {
  const { data: organizationTrips, error: countError } = await getSupabaseAdmin()
    .from('trips')
    .select('start_date, end_date')
    .eq('organization_id', organizationId);

  if (countError) {
    return null;
  }

  const activeTripsCount = countNonArchivedTrips(organizationTrips ?? []);

  try {
    const limits = await subscriptionPlanService.getLimitsForOrganizationAdmin(organizationId);

    if (!limits) {
      return {
        code: 'TRIP_LIMIT_REACHED',
        maxActieveReizen: 0,
        message: 'Geen actief abonnement gevonden. Neem contact op met uw accountmanager.',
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

function generateUniqueTripCode(): string {
  const now = new Date();
  const randomSuffix = Math.random()
    .toString(REISCODE_RANDOM_BASE)
    .substring(REISCODE_RANDOM_START, REISCODE_RANDOM_END)
    .toUpperCase();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${REISCODE_PREFIX}${now.getFullYear()}${month}${day}${randomSuffix}`;
}

class TripSlugConflictError extends Error {
  constructor() {
    super(TRIP_NAME_ALREADY_EXISTS_MESSAGE);
    this.name = 'TripSlugConflictError';
  }
}

function isSlugConflict(error: { code?: string; message?: string; details?: string }): boolean {
  if (error.code !== UNIQUE_VIOLATION_CODE) {
    return false;
  }
  const text = `${error.message ?? ''} ${error.details ?? ''}`;
  return SLUG_CONSTRAINT_NAMES.some((constraint) => text.includes(`"${constraint}"`));
}

async function insertTripWithRetry(
  tripData: Record<string, unknown>,
  initialTripCode: string,
): Promise<Trip> {
  let trip_code = initialTripCode;
  let attempts = 0;

  while (attempts < MAX_REISCODE_ATTEMPTS) {
    const { data, error } = await getSupabaseAdmin()
      .from('trips')
      .insert({ ...tripData, trip_code })
      .select()
      .single();

    if (!error) {
      return data as Trip;
    }

    const isDuplicateTripCode = error.message?.includes(DUPLICATE_REISCODE_ERROR);

    if (isDuplicateTripCode && attempts + 1 < MAX_REISCODE_ATTEMPTS) {
      attempts++;
      trip_code = generateUniqueTripCode();
      continue;
    }

    if (isSlugConflict(error)) {
      throw new TripSlugConflictError();
    }

    throw new Error(`Database error: ${error.message}`);
  }

  throw new Error('Failed to create trip after multiple attempts');
}

const CREATOR_COLUMN_NAMES = ['created_by_auth_user_id', 'created_on_behalf_by_admin'];

// Postgres 42703 / PostgREST PGRST204: the creator columns are not deployed yet.
function isMissingCreatorColumnError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : '';
  return CREATOR_COLUMN_NAMES.some((column) => message.includes(column));
}

// The creator columns land with a backend migration. Until it is deployed the
// insert falls back to the old shape so trip creation keeps working.
async function insertTripWithCreator(
  tripData: Record<string, unknown>,
  creatorColumns: Record<string, unknown>,
  initialTripCode: string,
): Promise<Trip> {
  try {
    return await insertTripWithRetry({ ...tripData, ...creatorColumns }, initialTripCode);
  } catch (error: unknown) {
    if (!isMissingCreatorColumnError(error)) {
      throw error;
    }
    console.error('[trip-create] creator columns missing, inserting without them');
    return insertTripWithRetry(tripData, initialTripCode);
  }
}

/** Card #604: no guide is fine; a chosen guide must belong to the organisation. */
async function isUnknownLeadGuide(
  organizationId: string,
  leadGuideId: string | null | undefined,
): Promise<boolean> {
  if (!leadGuideId) {
    return false;
  }
  const { data } = await getSupabaseAdmin()
    .from('guides')
    .select('id')
    .eq('id', leadGuideId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  return !data;
}

/** Why this trip may not be created (card #562 past end date, #604 unknown guide, trip limit), or null. */
async function findCreateTripRefusal(
  organizationId: string,
  formData: TripFormDataInput,
): Promise<CreateTripResult | null> {
  if (isTripEndDateInPast(formData.end_date)) {
    return { validationError: TRIP_END_DATE_IN_PAST_MESSAGE };
  }
  if (await isUnknownLeadGuide(organizationId, formData.lead_guide_id)) {
    return { validationError: TRIP_GUIDE_NOT_FOUND_MESSAGE };
  }
  const limitError = await checkTripLimitForOrganization(organizationId);
  return limitError ? { limitError } : null;
}

/** Inserts the trip; a duplicate trip name becomes a 409 validation result. */
async function insertOrReportNameConflict(
  tripData: Record<string, unknown>,
  creatorColumns: Record<string, unknown>,
  initialTripCode: string,
): Promise<CreateTripResult> {
  try {
    return { trip: await insertTripWithCreator(tripData, creatorColumns, initialTripCode) };
  } catch (error: unknown) {
    if (error instanceof TripSlugConflictError) {
      return { validationError: error.message, validationStatus: HTTP_CONFLICT };
    }
    throw error;
  }
}

export async function createTrip(params: {
  authHeader: string | null;
  organizationId: string;
  formData: TripFormDataInput;
}): Promise<CreateTripResult> {
  const { authHeader, organizationId, formData } = params;

  const authResult = await guardOrganizer(authHeader, organizationId);
  if (!authResult.user) {
    return { authError: authResult.error ?? 'Unauthorized', authStatus: authResult.status };
  }

  if (
    isOrganizerFromDifferentOrg(
      authResult.user.role,
      authResult.user.organizationId,
      organizationId,
    )
  ) {
    return {
      authError: 'Forbidden - Cannot create trips for other organizations',
      authStatus: 403,
    };
  }

  const refusal = await findCreateTripRefusal(organizationId, formData);
  if (refusal) {
    return refusal;
  }

  const defaultSettings = await fetchOrCreateTripSettings(organizationId);

  const tripData = {
    organization_id: organizationId,
    trip_name: formData.trip_name,
    trip_code: formData.trip_code,
    day_count: formData.day_count,
    status: formData.status || 'planned',
    start_date: formData.start_date,
    end_date: formData.end_date,
    description: formData.description || null,
    lead_guide_id: formData.lead_guide_id || null,
    ...defaultSettings,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const creatorColumns = {
    created_by_auth_user_id: authResult.user.authUserId,
    created_on_behalf_by_admin: authResult.user.actingAsAdmin === true,
  };
  return insertOrReportNameConflict(tripData, creatorColumns, formData.trip_code);
}

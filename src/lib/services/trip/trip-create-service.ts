import { DEFAULT_PAYMENT_REMINDER_DAYS } from '@/lib/helpers/payment-reminder-days';
import { isTripEndDateInPast } from '@/lib/helpers/trip-archive';
import { countNonArchivedTrips, isDuplicateTripCodeError } from '@/lib/helpers/trip-utils';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { subscriptionPlanService } from '@/lib/repositories/subscription-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { isHajjTrip } from '@/lib/utils/trip-type';

import { guardOrganizer, isOrganizerFromDifferentOrg } from './trip-auth-guard';
import {
  TRIP_END_DATE_IN_PAST_MESSAGE,
  TRIP_GUIDE_NOT_FOUND_MESSAGE,
  TRIP_HAJJ_MODULE_DISABLED_MESSAGE,
  TRIP_NAME_ALREADY_EXISTS_MESSAGE,
  tripLimitMessage,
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
const UNIQUE_VIOLATION_CODE = '23505';
// `trips_slug_key` is the old global constraint, the other the per-organisation
// one (card #662); the platform must work before and after that migration.
const SLUG_CONSTRAINT_NAMES = ['trips_slug_key', 'trips_organization_id_slug_key'];
const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;
// Raised by the database trigger on `trips` (card #766).
const DB_HAJJ_MODULE_DISABLED = 'HAJJ_MODULE_DISABLED';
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
        message: tripLimitMessage(0),
      };
    }

    if (limits.maxActieveReizen !== -1 && activeTripsCount >= limits.maxActieveReizen) {
      return {
        code: 'TRIP_LIMIT_REACHED',
        maxActieveReizen: limits.maxActieveReizen,
        message: tripLimitMessage(limits.maxActieveReizen),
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

class TripHajjModuleDisabledError extends Error {
  constructor() {
    super(TRIP_HAJJ_MODULE_DISABLED_MESSAGE);
    this.name = 'TripHajjModuleDisabledError';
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

    const isDuplicateTripCode = isDuplicateTripCodeError(error);

    if (isDuplicateTripCode && attempts + 1 < MAX_REISCODE_ATTEMPTS) {
      attempts++;
      trip_code = generateUniqueTripCode();
      continue;
    }

    if (isSlugConflict(error)) {
      throw new TripSlugConflictError();
    }
    if (error.message === DB_HAJJ_MODULE_DISABLED) {
      throw new TripHajjModuleDisabledError();
    }

    throw new Error(`Database error: ${error.message}`);
  }

  throw new Error('Failed to create trip after multiple attempts');
}

// Columns that land with a backend migration, grouped as the migrations add them: who created the
// trip (card #511) and the room count mode (card #853).
const LATER_COLUMN_GROUPS = [
  ['created_by_auth_user_id', 'created_on_behalf_by_admin'],
  ['room_count_mode'],
];

/** The group a "column does not exist" error names (Postgres 42703 / PostgREST PGRST204). */
function missingColumnsIn(error: unknown, sent: Record<string, unknown>): string[] | undefined {
  const message = error instanceof Error ? error.message : '';
  return LATER_COLUMN_GROUPS.find((group) =>
    group.some((column) => column in sent && message.includes(column)),
  );
}

// Until such a migration is deployed the insert falls back to the old shape, so trip creation
// keeps working.
async function insertTripWithLaterColumns(
  tripData: Record<string, unknown>,
  laterColumns: Record<string, unknown>,
  initialTripCode: string,
): Promise<Trip> {
  try {
    return await insertTripWithRetry({ ...tripData, ...laterColumns }, initialTripCode);
  } catch (error: unknown) {
    const missing = missingColumnsIn(error, laterColumns);
    if (!missing) {
      throw error;
    }
    console.error(`[trip-create] columns missing, inserting without them: ${missing.join(', ')}`);
    const known = Object.entries(laterColumns).filter(([column]) => !missing.includes(column));
    return insertTripWithLaterColumns(tripData, Object.fromEntries(known), initialTripCode);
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

const HAJJ_MODULE_REFUSAL: CreateTripResult = {
  validationError: TRIP_HAJJ_MODULE_DISABLED_MESSAGE,
  validationStatus: HTTP_FORBIDDEN,
};

/** Card #766: a Hajj trip while the organisation has the Hajj module off. */
async function isHajjTripWithoutModule(
  organizationId: string,
  formData: TripFormDataInput,
): Promise<boolean> {
  if (!isHajjTrip(formData)) {
    return false;
  }
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('hajj_enabled')
    .eq('id', organizationId)
    .maybeSingle();
  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }
  return data?.hajj_enabled !== true;
}

/**
 * Why this trip may not be created (card #562 past end date, #604 unknown guide, #766 Hajj module,
 * trip limit), or null.
 */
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
  if (await isHajjTripWithoutModule(organizationId, formData)) {
    return HAJJ_MODULE_REFUSAL;
  }
  const limitError = await checkTripLimitForOrganization(organizationId);
  return limitError ? { limitError } : null;
}

/** Inserts the trip; a duplicate trip name or a Hajj module refusal becomes a validation result. */
async function insertOrReportNameConflict(
  tripData: Record<string, unknown>,
  laterColumns: Record<string, unknown>,
  initialTripCode: string,
): Promise<CreateTripResult> {
  try {
    return { trip: await insertTripWithLaterColumns(tripData, laterColumns, initialTripCode) };
  } catch (error: unknown) {
    if (error instanceof TripSlugConflictError) {
      return { validationError: error.message, validationStatus: HTTP_CONFLICT };
    }
    if (error instanceof TripHajjModuleDisabledError) {
      return HAJJ_MODULE_REFUSAL;
    }
    throw error;
  }
}

function buildTripRow(
  organizationId: string,
  formData: TripFormDataInput,
  defaultSettings: TripDefaultSettings,
) {
  return {
    organization_id: organizationId,
    trip_name: formData.trip_name,
    trip_code: formData.trip_code,
    type: formData.type,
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
}

export async function createTrip(params: {
  authHeader: string | null;
  organizationId: string;
  formData: TripFormDataInput;
}): Promise<CreateTripResult> {
  const { authHeader, organizationId, formData } = params;

  const authResult = await guardOrganizer(authHeader, organizationId);
  if (!authResult.user) {
    return {
      authError: authResult.error ?? (await serverMessage('access.unauthorized')),
      authStatus: authResult.status,
    };
  }

  if (
    isOrganizerFromDifferentOrg(
      authResult.user.role,
      authResult.user.organizationId,
      organizationId,
    )
  ) {
    return {
      authError: await serverMessage('access.createTripOtherOrg'),
      authStatus: 403,
    };
  }

  const refusal = await findCreateTripRefusal(organizationId, formData);
  if (refusal) {
    return refusal;
  }

  const defaultSettings = await fetchOrCreateTripSettings(organizationId);

  const tripData = buildTripRow(organizationId, formData, defaultSettings);

  const laterColumns = {
    created_by_auth_user_id: authResult.user.authUserId,
    created_on_behalf_by_admin: authResult.user.actingAsAdmin === true,
    ...(formData.room_count_mode ? { room_count_mode: formData.room_count_mode } : {}),
  };
  return insertOrReportNameConflict(tripData, laterColumns, formData.trip_code);
}

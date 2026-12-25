import { isArchivedTripUpdateAllowed } from '@/lib/helpers/archived-trip-edits';
import {
  formatTripGuideNames,
  GROUP_GUIDES_EMBED,
  type GroupGuideLink,
  LEAD_GUIDE_EMBED,
  toGroupsWithGuides,
} from '@/lib/helpers/group-guides';
import {
  assertValidPaymentReminderDays,
  DEFAULT_PAYMENT_REMINDER_DAYS,
  toSettingsWriteError,
} from '@/lib/helpers/payment-reminder-days';
import {
  isTripArchived,
  isTripEndDateInPast,
  withEffectiveTripStatus,
} from '@/lib/helpers/trip-archive';
import { countNonArchivedTrips, isDuplicateTripCodeError } from '@/lib/helpers/trip-utils';
import { withHajjReadOnly } from '@/lib/services/hajj-trips/hajj-read-only';
import { findTripBookingNumber } from '@/lib/services/trip/trip-booking-number';
import {
  EditConflictError,
  TRIP_END_DATE_IN_PAST_MESSAGE,
  TRIP_PILGRIM_HAJJ_CODE,
  TripArchivedError,
  TripPilgrimBookedError,
  TripPilgrimHajjError,
} from '@/lib/services/trip/trip-refusals';
import { supabase } from '@/lib/supabase/client';
import { renamedTransportRoutes } from '@/lib/utils/transport-route-utils';
import { type TripType, UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';
import { stayLabelOf } from '@/lib/utils/upgrade-hotels';

import { subscriptionPlanService } from './subscription-repository';
import { tripSettingsService } from './trip-settings-repository';
import {
  fetchTripStayHotels,
  HotelInUseError,
  hotelReferencesFrom,
  isHotelInUseRefusal,
} from './upgrade-hotel-repository';

import type { TripStayHotel } from './upgrade-hotel-repository';
import type { ArchivableTrip } from '@/lib/helpers/trip-archive';
import type {
  GroupGuide,
  Trip,
  TripAccommodation,
  TripFlight,
  TripFlightWritePayload,
  TripFormData,
  TripTransport,
  TripWithDetails,
} from '@/lib/types';
import type { RouteRename, TransportRouteRow } from '@/lib/utils/transport-route-utils';

// ============================================================
// Trip Repository
// Extracted from lib/database.ts — tripService
// ============================================================

const REISCODE_PREFIX = 'UMR';
const MAX_REISCODE_ATTEMPTS = 3;
const REISCODE_RANDOM_BASE = 36;
const REISCODE_RANDOM_END = 8;

async function fetchTripArchiveFields(tripId: string): Promise<ArchivableTrip | null> {
  const { data, error } = await supabase
    .from('trips')
    .select('status, end_date')
    .eq('id', tripId)
    .single();

  if (error || !data) {
    return null;
  }

  return data;
}

const TRIP_DELETE_FALLBACK_ERROR = 'Er is een fout opgetreden bij het verwijderen van de reis.';

async function readRefusalMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === 'string' && body.error.length > 0 ? body.error : fallback;
  } catch {
    return fallback;
  }
}

function generateUniqueTripCode(): string {
  const now = new Date();
  const randomSuffix = Math.random()
    .toString(REISCODE_RANDOM_BASE)
    .substring(2, REISCODE_RANDOM_END)
    .toUpperCase();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${REISCODE_PREFIX}${now.getFullYear()}${month}${day}${randomSuffix}`;
}

async function fetchTripDefaultSettings(organizationId: string): Promise<{
  max_group_size: number;
  publish_trip_on_site: boolean;
  notify_on_schedule_change: boolean;
  show_schedule_days_before_departure: number;
  send_survey_days_after_trip: number;
  auto_deactivate_pilgrims_days_after_trip: number;
  payment_reminder_days_before_departure: number;
}> {
  const fallback = {
    max_group_size: 15,
    publish_trip_on_site: true,
    notify_on_schedule_change: true,
    show_schedule_days_before_departure: 7,
    send_survey_days_after_trip: 1,
    auto_deactivate_pilgrims_days_after_trip: 14,
    payment_reminder_days_before_departure: DEFAULT_PAYMENT_REMINDER_DAYS,
  };

  try {
    const settings = await tripSettingsService.getOrCreate(organizationId);
    return {
      max_group_size: settings.max_group_size,
      publish_trip_on_site: true,
      notify_on_schedule_change: settings.notify_on_schedule_change,
      show_schedule_days_before_departure: settings.show_schedule_days_before_departure,
      send_survey_days_after_trip: settings.send_survey_days_after_trip,
      auto_deactivate_pilgrims_days_after_trip:
        settings.auto_deactivate_pilgrims_days_after_trip ??
        fallback.auto_deactivate_pilgrims_days_after_trip,
      payment_reminder_days_before_departure:
        settings.payment_reminder_days_before_departure ?? DEFAULT_PAYMENT_REMINDER_DAYS,
    };
  } catch {
    return fallback;
  }
}

async function checkTripLimit(organizationId: string, activeCount: number): Promise<void> {
  const limits = await subscriptionPlanService.getLimitsForOrganization(organizationId);

  if (!limits) {
    throw new Error('TRIP_LIMIT_REACHED:0');
  }

  if (limits.maxActieveReizen !== -1 && activeCount >= limits.maxActieveReizen) {
    throw new Error(`TRIP_LIMIT_REACHED:${limits.maxActieveReizen}`);
  }
}

async function insertTripWithRetry(tripData: Record<string, unknown>): Promise<Trip> {
  let trip_code = tripData.trip_code as string;
  let attempts = 0;

  while (attempts < MAX_REISCODE_ATTEMPTS) {
    const { data, error } = await supabase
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

    throw new Error(`Database error: ${error.message}`);
  }

  throw new Error('Failed to create trip after multiple attempts');
}

async function removePilgrimFromRooms(pilgrimId: string): Promise<void> {
  try {
    const { roomAssignmentService } = await import('./room-repository');
    await roomAssignmentService.removePilgrimFromAllRooms(pilgrimId);
  } catch {
    // intentionally ignored
  }
}

async function removePilgrimFromGroups(tripId: string, pilgrimId: string): Promise<void> {
  try {
    const groupIds = await supabase
      .from('groups')
      .select('id')
      .eq('trip_id', tripId)
      .then(({ data }) => data?.map((grp) => grp.id) || []);

    await supabase
      .from('group_pilgrims')
      .delete()
      .eq('pilgrim_id', pilgrimId)
      .in('group_id', groupIds);
  } catch {
    // intentionally ignored
  }
}

async function updatePilgrimStatusAfterTripAdd(
  pilgrimId: string,
  organizationId: string,
): Promise<void> {
  try {
    const { data: pilgrimData } = await supabase
      .from('pilgrims')
      .select('auth_user_id')
      .eq('id', pilgrimId)
      .single();

    if (!pilgrimData?.auth_user_id) {
      return;
    }

    const { data: userRecord } = await supabase
      .from('users')
      .select('id')
      .eq('auth_user_id', pilgrimData.auth_user_id)
      .eq('organization_id', organizationId)
      .single();

    if (!userRecord?.id) {
      return;
    }

    await supabase.rpc('update_pilgrim_status_for_user', {
      p_user_id: userRecord.id,
      p_organization_id: organizationId,
    });
  } catch {
    // intentionally ignored
  }
}

type TripSettingsData = {
  max_group_size?: number;
  publish_trip_on_site?: boolean;
  notify_on_schedule_change?: boolean;
  show_schedule_days_before_departure?: number;
  send_survey_days_after_trip?: number;
  auto_deactivate_pilgrims_days_after_trip?: number;
  payment_reminder_days_before_departure?: number;
};

/**
 * Transport routes only carry the hotels as free text ("<from> > <to>"), so a
 * hotel change on an accommodation would otherwise leave every route that names
 * the old hotel pointing at a hotel the trip no longer uses (card #249).
 */
async function renameInTransportRoutes(tripId: string, renames: RouteRename[]): Promise<void> {
  const routes = await fetchTransportRoutes(tripId);
  const renamed = renamedTransportRoutes(routes, renames);
  await Promise.all(renamed.map((route) => updateTransportRouteName(route.id, route.route_name)));
}

/** The stay as routes name it before and after a change to its hotels (card #801). */
function stayRename(before: TripStayHotel[], after: TripStayHotel[], hotelId: string): RouteRename {
  const changed = [...before, ...after].find((hotel) => hotel.id === hotelId);
  const standardId = changed?.upgrade_of_id ?? hotelId;
  return [stayLabelOf(before, standardId), stayLabelOf(after, standardId)];
}

async function syncTransportRoutesForHotelChange(
  change: { tripId: string; hotelId: string; previousName: string },
  nextName: string | undefined,
): Promise<void> {
  const { tripId, hotelId, previousName } = change;
  if (nextName === undefined || nextName === previousName) {
    return;
  }
  const hotels = await fetchTripStayHotels(tripId);
  const before = hotels.map((hotel) =>
    hotel.id === hotelId ? { ...hotel, hotel_name: previousName } : hotel,
  );
  const after = hotels.map((hotel) =>
    hotel.id === hotelId ? { ...hotel, hotel_name: nextName } : hotel,
  );
  await renameInTransportRoutes(tripId, [
    stayRename(before, after, hotelId),
    [previousName, nextName],
  ]);
}

async function removeFromTransportRoutes(
  tripId: string,
  hotelsBefore: TripStayHotel[],
  hotelId: string,
): Promise<void> {
  const after = hotelsBefore.filter((hotel) => hotel.id !== hotelId);
  await renameInTransportRoutes(tripId, [stayRename(hotelsBefore, after, hotelId)]);
}

async function fetchTransportRoutes(tripId: string): Promise<TransportRouteRow[]> {
  const { data, error } = await supabase
    .from('trip_transport')
    .select('id, route_name')
    .eq('trip_id', tripId);
  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }
  return data ?? [];
}

async function updateTransportRouteName(transportId: string, routeName: string): Promise<void> {
  const { error } = await supabase
    .from('trip_transport')
    .update({ route_name: routeName, updated_at: new Date().toISOString() })
    .eq('id', transportId);
  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }
}

// Raised by the trips_guard_archived_dates trigger (backend, card #562).
const DB_ARCHIVED_DATES_LOCKED = 'TRIP_ARCHIVED_DATES_LOCKED';

function toTripUpdateError(error: { message: string }): Error {
  if (error.message.includes(DB_ARCHIVED_DATES_LOCKED)) {
    return new TripArchivedError();
  }
  return new Error(`Database error: ${error.message}`);
}

// Raised by trg_trip_pilgrims_protect_booked (backend, card #635).
const DB_TRIP_PILGRIM_BOOKED = 'TRIP_PILGRIM_BOOKED';

function toTripPilgrimRemoveError(error: { message: string }): Error {
  if (error.message.includes(DB_TRIP_PILGRIM_BOOKED)) {
    return new TripPilgrimBookedError();
  }
  if (error.message.includes(TRIP_PILGRIM_HAJJ_CODE)) {
    return new TripPilgrimHajjError();
  }
  return new Error(`Database error: ${error.message}`);
}

// `*` on purpose: a backend without trip_pilgrims.booking_pilgrim_id yet
// simply returns no such key, which reads as "not booked".
async function assertPilgrimNotBooked(tripId: string, pilgrimId: string): Promise<void> {
  const { data, error } = await supabase
    .from('trip_pilgrims')
    .select('*')
    .eq('trip_id', tripId)
    .eq('pilgrim_id', pilgrimId)
    .maybeSingle();

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }
  if (data?.booking_pilgrim_id) {
    throw new TripPilgrimBookedError(data.booking_number);
  }
  // Card #773: refused here too, before the rooms and groups are touched.
  if (data?.hajj_registration_id) {
    throw new TripPilgrimHajjError();
  }
}

/** Updates the flight only while its `updated_at` is still `expectedUpdatedAt`; otherwise another organiser got there first. */
async function updateFlightIfUnchanged(
  flightId: string,
  flightData: Partial<TripFlightWritePayload>,
  expectedUpdatedAt: string,
): Promise<TripFlight> {
  const { data, error } = await supabase
    .from('trip_flights')
    .update({ ...flightData, updated_at: new Date().toISOString() })
    .eq('id', flightId)
    .eq('updated_at', expectedUpdatedAt)
    .select()
    .maybeSingle();

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }
  if (!data) {
    throw new EditConflictError();
  }
  return data as TripFlight;
}

/** Why a hotel delete was refused: what still uses the hotel, else the database error. */
function deleteHotelError(
  error: { message: string; code?: string; details?: string | null },
  hotelName: string,
): Error {
  return isHotelInUseRefusal(error)
    ? new HotelInUseError(hotelReferencesFrom(error.details, hotelName))
    : new Error(`Database error: ${error.message}`);
}

export const tripService = {
  async isArchived(tripId: string): Promise<boolean> {
    return isTripArchived(await fetchTripArchiveFields(tripId));
  },

  async getActiveTripsCount(organizationId: string): Promise<number> {
    const { data, error } = await supabase
      .from('trips')
      .select('start_date, end_date')
      .eq('organization_id', organizationId);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return countNonArchivedTrips(data ?? []);
  },

  // Perf: lightweight variant for list views that render only the trip's
  // summary fields (name, dates, status, counts, group guide names, and the
  // accommodations needed to display the current-trip location). Counts
  // come from PostgREST relationship aggregates on groups / trip_pilgrims
  // — live and accurate, computed via index seeks on trip_id — rather than
  // the denormalised columns on `trips`, which are not kept in sync by any
  // trigger and were rendering as 0 / stale.
  // Used by: reizen list page, kortingscodes page, organisator dashboard.
  // Card #766: the Umrah lists show Umrah trips; only the Hadj section asks for Hajj trips.
  async getSummaryByOrganizationId(
    organizationId: string,
    type: TripType = UMRAH_TRIP_TYPE,
  ): Promise<Trip[]> {
    const { data, error } = await supabase
      .from('trips')
      .select(
        `
        id,
        organization_id,
        trip_name,
        trip_code,
        start_date,
        end_date,
        status,
        lead_guide_id,
        ${LEAD_GUIDE_EMBED},
        groups(id, ${GROUP_GUIDES_EMBED}),
        trip_pilgrims(count),
        trip_accommodations(id, city, check_in_date, check_out_date)
      `,
      )
      .eq('organization_id', organizationId)
      .eq('type', type)
      .order('start_date', { ascending: false })
      // Unique final key: many trips share a start date and the page shows this order as is.
      .order('id', { ascending: true });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    type SummaryRow = {
      groups: { id: string; group_guides: GroupGuideLink[] | null }[] | null;
      lead_guide: GroupGuide | null;
      trip_pilgrims: { count: number }[] | null;
      [key: string]: unknown;
    };

    return (data || []).map((row) => {
      const trip = row as unknown as SummaryRow;
      const groups = toGroupsWithGuides(trip.groups);
      return {
        ...trip,
        // Card #610: every guide linked to a group of the trip, else the lead guide (card #604).
        groups,
        guides_info: formatTripGuideNames(groups, trip.lead_guide),
        pilgrim_count: trip.trip_pilgrims?.[0]?.count ?? 0,
        groups_count: trip.groups?.length ?? 0,
      };
    }) as unknown as Trip[];
  },

  async getByOrganizationId(organizationId: string): Promise<Trip[]> {
    const { data, error } = await supabase
      .from('trips')
      .select(
        `
        *,
        begeleider:guides!trips_lead_guide_id_fkey(id, first_name, last_name),
        trip_pilgrims(id),
        groups(id),
        trip_accommodations(id, city, check_in_date, check_out_date)
      `,
      )
      .eq('organization_id', organizationId)
      .order('start_date', { ascending: false });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return (data || []).map((trip) => ({
      ...trip,
      guides_info: trip.begeleider
        ? `${trip.begeleider.first_name} ${trip.begeleider.last_name}`
        : null,
      pilgrim_count: trip.trip_pilgrims ? trip.trip_pilgrims.length : 0,
      groups_count: trip.groups ? trip.groups.length : 0,
    })) as Trip[];
  },

  async getById(tripId: string): Promise<Trip> {
    const { data, error } = await supabase.from('trips').select('*').eq('id', tripId).single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return withHajjReadOnly(supabase, withEffectiveTripStatus(data as Trip));
  },

  async create(organizationId: string, formData: TripFormData): Promise<Trip> {
    // Card #562: a trip that would be archived on creation is refused.
    if (isTripEndDateInPast(formData.end_date)) {
      throw new Error(TRIP_END_DATE_IN_PAST_MESSAGE);
    }

    try {
      const activeTripsCount = await this.getActiveTripsCount(organizationId);
      await checkTripLimit(organizationId, activeTripsCount);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('TRIP_LIMIT_REACHED')) {
        throw error;
      }
    }

    const defaultSettings = await fetchTripDefaultSettings(organizationId);

    const tripData = {
      organization_id: organizationId,
      trip_name: formData.trip_name,
      trip_code: formData.trip_code,
      day_count: formData.day_count,
      status: formData.status,
      start_date: formData.start_date,
      end_date: formData.end_date,
      description: formData.description || null,
      lead_guide_id: formData.lead_guide_id || null,
      ...defaultSettings,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    return insertTripWithRetry(tripData);
  },

  async update(tripId: string, formData: Partial<TripFormData>): Promise<Trip> {
    // Card #506 / #562: an archived trip (status or end date passed) may only be renamed.
    if ((await this.isArchived(tripId)) && !isArchivedTripUpdateAllowed(formData)) {
      throw new TripArchivedError();
    }

    // Card #766: the type is fixed at creation; the database refuses a change.
    const changes: Partial<TripFormData> = { ...formData };
    delete changes.type;

    const { data, error } = await supabase
      .from('trips')
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq('id', tripId)
      .select()
      .single();

    if (error) {
      throw toTripUpdateError(error);
    }

    return data as Trip;
  },

  /**
   * Deletes through DELETE /api/trips/[tripId] (card #506): the server
   * refuses a trip with bookings that are not cancelled. A refusal throws
   * with the server's Dutch message (e.g. TRIP_HAS_BOOKINGS).
   */
  async delete(tripId: string): Promise<boolean> {
    const response = await fetch(`/api/trips/${encodeURIComponent(tripId)}`, {
      method: 'DELETE',
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error(await readRefusalMessage(response, TRIP_DELETE_FALLBACK_ERROR));
    }

    return true;
  },

  async removePilgrimFromTrip(tripId: string, pilgrimId: string): Promise<boolean> {
    const isArchived = await this.isArchived(tripId);
    if (isArchived) {
      throw new TripArchivedError();
    }

    await assertPilgrimNotBooked(tripId, pilgrimId);
    await removePilgrimFromRooms(pilgrimId);
    await removePilgrimFromGroups(tripId, pilgrimId);

    const { error } = await supabase
      .from('trip_pilgrims')
      .delete()
      .eq('trip_id', tripId)
      .eq('pilgrim_id', pilgrimId);

    if (error) {
      throw toTripPilgrimRemoveError(error);
    }

    return true;
  },

  async getStats(
    organizationId: string,
  ): Promise<{ total: number; planned: number; on_trip: number; archived: number }> {
    const { data, error } = await supabase
      .from('trips')
      .select('status')
      .eq('organization_id', organizationId);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return {
      total: data.length,
      planned: data.filter((trip) => trip.status === 'planned').length,
      on_trip: data.filter((trip) => trip.status === 'on_trip').length,
      archived: data.filter((trip) => trip.status === 'archived').length,
    };
  },

  async getActiveCount(): Promise<number> {
    const { count, error } = await supabase
      .from('trips')
      .select('*', { count: 'exact', head: true })
      .in('status', ['planned', 'on_trip']);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return count || 0;
  },

  async getWithDetails(tripId: string): Promise<TripWithDetails> {
    // Perf: the trip dashboard used to issue five concurrent PostgREST queries
    // from the browser. On cold connections those evaluations of the guide
    // RLS policies were saturating Postgres and tripping the 8 s statement
    // timeout. Delegate to a server route that runs the same fetches with
    // the service-role client (no RLS) and returns one payload.
    const response = await fetch(`/api/trips/${encodeURIComponent(tripId)}/dashboard`, {
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error(`Failed to load trip dashboard (HTTP ${response.status})`);
    }

    const details = (await response.json()) as TripWithDetails;
    return withHajjReadOnly(supabase, withEffectiveTripStatus(details));
  },

  async createFlight(tripId: string, flightData: TripFlightWritePayload): Promise<TripFlight> {
    // Card #562: flights of an archived trip are locked (also by RLS).
    if (await this.isArchived(tripId)) {
      throw new TripArchivedError();
    }

    const { data, error } = await supabase
      .from('trip_flights')
      .insert({
        trip_id: tripId,
        ...flightData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripFlight;
  },

  async createAccommodation(
    tripId: string,
    accommodationData: Omit<TripAccommodation, 'id' | 'trip_id' | 'created_at' | 'updated_at'>,
  ): Promise<TripAccommodation> {
    const { data, error } = await supabase
      .from('trip_accommodations')
      .insert({
        trip_id: tripId,
        ...accommodationData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripAccommodation;
  },

  async createTransport(
    tripId: string,
    transportData: Omit<TripTransport, 'id' | 'trip_id' | 'created_at' | 'updated_at'>,
  ): Promise<TripTransport> {
    const { data, error } = await supabase
      .from('trip_transport')
      .insert({
        trip_id: tripId,
        ...transportData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripTransport;
  },

  /**
   * `expectedUpdatedAt` is the row's `updated_at` as the form loaded it: when set, the write is a
   * compare-and-set and an organiser who saved in between makes this one throw EditConflictError.
   */
  async updateFlight(
    flightId: string,
    flightData: Partial<TripFlightWritePayload>,
    expectedUpdatedAt?: string | null,
  ): Promise<TripFlight> {
    const { data: flight, error: fetchError } = await supabase
      .from('trip_flights')
      .select('trip_id')
      .eq('id', flightId)
      .single();

    if (fetchError || !flight) {
      throw new Error(`Flight not found: ${fetchError?.message}`);
    }

    const isArchived = await this.isArchived(flight.trip_id);
    if (isArchived) {
      throw new TripArchivedError();
    }

    if (expectedUpdatedAt) {
      return updateFlightIfUnchanged(flightId, flightData, expectedUpdatedAt);
    }

    const { data, error } = await supabase
      .from('trip_flights')
      .update({ ...flightData, updated_at: new Date().toISOString() })
      .eq('id', flightId)
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripFlight;
  },

  async updateAccommodation(
    accommodationId: string,
    accommodationData: Partial<
      Omit<TripAccommodation, 'id' | 'trip_id' | 'created_at' | 'updated_at'>
    >,
  ): Promise<TripAccommodation> {
    const { data: accommodation, error: fetchError } = await supabase
      .from('trip_accommodations')
      .select('trip_id, hotel_name')
      .eq('id', accommodationId)
      .single();

    if (fetchError || !accommodation) {
      throw new Error(`Accommodation not found: ${fetchError?.message}`);
    }

    const isArchived = await this.isArchived(accommodation.trip_id);
    if (isArchived) {
      throw new TripArchivedError();
    }

    const { data, error } = await supabase
      .from('trip_accommodations')
      .update({ ...accommodationData, updated_at: new Date().toISOString() })
      .eq('id', accommodationId)
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    await syncTransportRoutesForHotelChange(
      {
        tripId: accommodation.trip_id,
        hotelId: accommodationId,
        previousName: accommodation.hotel_name ?? '',
      },
      accommodationData.hotel_name,
    );

    return data as TripAccommodation;
  },

  /** Card #801: only the hotel is sent; the database copies city, dates, times and zone. */
  async createUpgradeHotel(
    tripId: string,
    hotel: { upgrade_of_id: string; hotel_name: string; accommodation_id?: string | null },
  ): Promise<void> {
    if (await this.isArchived(tripId)) {
      throw new TripArchivedError();
    }

    const before = await fetchTripStayHotels(tripId);
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('trip_accommodations')
      .insert({ trip_id: tripId, ...hotel, created_at: now, updated_at: now });
    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    const after = await fetchTripStayHotels(tripId);
    await renameInTransportRoutes(tripId, [
      [stayLabelOf(before, hotel.upgrade_of_id), stayLabelOf(after, hotel.upgrade_of_id)],
    ]);
  },

  async deleteAccommodation(accommodationId: string): Promise<void> {
    const { data: accommodation, error: fetchError } = await supabase
      .from('trip_accommodations')
      .select('*')
      .eq('id', accommodationId)
      .single();

    if (fetchError || !accommodation) {
      throw new Error(`Accommodation not found: ${fetchError?.message}`);
    }

    const isArchived = await this.isArchived(accommodation.trip_id);
    if (isArchived) {
      throw new TripArchivedError();
    }

    const hotelsBefore = accommodation.upgrade_of_id
      ? await fetchTripStayHotels(accommodation.trip_id)
      : [];
    const { error } = await supabase.from('trip_accommodations').delete().eq('id', accommodationId);

    if (error) {
      throw deleteHotelError(error, accommodation.hotel_name ?? '');
    }

    if (accommodation.upgrade_of_id) {
      await removeFromTransportRoutes(accommodation.trip_id, hotelsBefore, accommodationId);
    }
  },

  async updateTransport(
    transportId: string,
    transportData: Partial<Omit<TripTransport, 'id' | 'trip_id' | 'created_at' | 'updated_at'>>,
  ): Promise<TripTransport> {
    const { data: transport, error: fetchError } = await supabase
      .from('trip_transport')
      .select('trip_id')
      .eq('id', transportId)
      .single();

    if (fetchError || !transport) {
      throw new Error(`Transport not found: ${fetchError?.message}`);
    }

    const isArchived = await this.isArchived(transport.trip_id);
    if (isArchived) {
      throw new TripArchivedError();
    }

    const { data, error } = await supabase
      .from('trip_transport')
      .update({ ...transportData, updated_at: new Date().toISOString() })
      .eq('id', transportId)
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripTransport;
  },

  async updateSettings(tripId: string, settingsData: TripSettingsData): Promise<Trip> {
    assertValidPaymentReminderDays(settingsData);
    const isArchived = await this.isArchived(tripId);
    if (isArchived) {
      throw new TripArchivedError();
    }

    const { data, error } = await supabase
      .from('trips')
      .update({ ...settingsData, updated_at: new Date().toISOString() })
      .eq('id', tripId)
      .select()
      .single();

    if (error) {
      throw toSettingsWriteError(error.message);
    }

    return data as Trip;
  },

  async addPilgrimToTrip(tripId: string, pilgrimId: string) {
    const { data: tripData, error: tripError } = await supabase
      .from('trips')
      .select('organization_id')
      .eq('id', tripId)
      .single();

    if (tripError || !tripData) {
      throw new Error('Database error: Could not find trip');
    }

    const bookingNumber = await findTripBookingNumber(supabase, tripId, pilgrimId);
    const { data, error } = await supabase
      .from('trip_pilgrims')
      .insert({ trip_id: tripId, pilgrim_id: pilgrimId, booking_number: bookingNumber })
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    await updatePilgrimStatusAfterTripAdd(pilgrimId, tripData.organization_id);

    return data;
  },
};

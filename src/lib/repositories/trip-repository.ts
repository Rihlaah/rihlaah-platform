import { supabase } from '@/lib/supabase/client';

import { subscriptionPlanService } from './subscription-repository';
import { tripSettingsService } from './trip-settings-repository';

import type {
  Trip,
  TripAccommodation,
  TripFlight,
  TripFormData,
  TripTransport,
  TripWithDetails,
} from '@/lib/types';

// ============================================================
// Trip Repository
// Extracted from lib/database.ts — tripService
// ============================================================

const TRIP_ACTIVE_STATUSES = ['on_trip', 'planned'] as const;
const TRIP_ARCHIVED_STATUS = 'archived';
const TRIP_CODE_PREFIX = 'UMR';
const MAX_TRIP_CODE_ATTEMPTS = 3;
const TRIP_CODE_RANDOM_BASE = 36;
const TRIP_CODE_RANDOM_END = 8;

async function fetchTripStatus(tripId: string): Promise<string | null> {
  const { data, error } = await supabase.from('trips').select('status').eq('id', tripId).single();

  if (error || !data) {
    console.error('Error checking trip status:', error);
    return null;
  }

  return data.status;
}

function generateUniqueTripCode(): string {
  const now = new Date();
  const randomSuffix = Math.random()
    .toString(TRIP_CODE_RANDOM_BASE)
    .substring(2, TRIP_CODE_RANDOM_END)
    .toUpperCase();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${TRIP_CODE_PREFIX}${now.getFullYear()}${month}${day}${randomSuffix}`;
}

async function fetchTripDefaultSettings(organizationId: string): Promise<{
  max_group_size: number;
  publish_trip_on_site: boolean;
  notify_on_schedule_change: boolean;
  show_schedule_days_before_departure: number;
  send_survey_days_after_trip: number;
  auto_deactivate_pilgrims_days_after_trip: number;
}> {
  const fallback = {
    max_group_size: 15,
    publish_trip_on_site: true,
    notify_on_schedule_change: true,
    show_schedule_days_before_departure: 7,
    send_survey_days_after_trip: 1,
    auto_deactivate_pilgrims_days_after_trip: 14,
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

  if (limits.maxActiveTrips !== -1 && activeCount >= limits.maxActiveTrips) {
    throw new Error(`TRIP_LIMIT_REACHED:${limits.maxActiveTrips}`);
  }
}

async function insertTripWithRetry(tripData: Record<string, unknown>): Promise<Trip> {
  let trip_code = tripData.trip_code as string;
  let attempts = 0;

  while (attempts < MAX_TRIP_CODE_ATTEMPTS) {
    const { data, error } = await supabase
      .from('trips')
      .insert({ ...tripData, trip_code })
      .select()
      .single();

    if (!error) {
      return data as Trip;
    }

    const isDuplicateTripCode = error.message?.includes(
      'duplicate key value violates unique constraint "trips_trip_code_key"',
    );

    if (isDuplicateTripCode && attempts + 1 < MAX_TRIP_CODE_ATTEMPTS) {
      attempts++;
      trip_code = generateUniqueTripCode();
      continue;
    }

    console.error('Error creating trip:', error);
    throw new Error(`Database error: ${error.message}`);
  }

  throw new Error('Failed to create trip after multiple attempts');
}

async function removePilgrimFromRooms(pilgrimId: string): Promise<void> {
  try {
    const { roomAssignmentService } = await import('./room-repository');
    const removedAssignments = await roomAssignmentService.removePilgrimFromAllRooms(pilgrimId);
    if (removedAssignments.length > 0) {
      console.warn(`Removed pilgrim from ${removedAssignments.length} room assignment(s)`);
    }
  } catch (error) {
    console.error('Error removing pilgrim from room assignments:', error);
  }
}

async function removePilgrimFromGroups(tripId: string, pilgrimId: string): Promise<void> {
  try {
    const groupIds = await supabase
      .from('groups')
      .select('id')
      .eq('trip_id', tripId)
      .then(({ data }) => data?.map((grp) => grp.id) || []);

    const { error: groupError } = await supabase
      .from('group_pilgrims')
      .delete()
      .eq('pilgrim_id', pilgrimId)
      .in('group_id', groupIds);

    if (groupError) {
      console.error('Error removing pilgrim from groups:', groupError);
    }
  } catch (error) {
    console.error('Error removing pilgrim from groups:', error);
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

    const { error: statusError } = await supabase.rpc('update_pilgrim_status_for_user', {
      p_user_id: userRecord.id,
      p_organization_id: organizationId,
    });

    if (statusError) {
      console.warn(`Could not update status for pilgrim ${pilgrimId}:`, statusError);
    }
  } catch (error) {
    console.warn(`Error updating status for pilgrim ${pilgrimId}:`, error);
  }
}

type TripSettingsData = {
  max_group_size?: number;
  publish_trip_on_site?: boolean;
  notify_on_schedule_change?: boolean;
  show_schedule_days_before_departure?: number;
  send_survey_days_after_trip?: number;
  auto_deactivate_pilgrims_days_after_trip?: number;
};

export const tripService = {
  async isArchived(tripId: string): Promise<boolean> {
    const status = await fetchTripStatus(tripId);
    return status === TRIP_ARCHIVED_STATUS;
  },

  async getActiveTripsCount(organizationId: string): Promise<number> {
    const { count, error } = await supabase
      .from('trips')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .in('status', TRIP_ACTIVE_STATUSES);

    if (error) {
      console.error('Error counting active trips:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return count || 0;
  },

  // Perf: lightweight variant for list views that render only the trip's
  // summary fields (name, dates, status, counts, lead-guide name, and the
  // accommodations needed to display the current-trip location). Counts
  // come from PostgREST relationship aggregates on groups / trip_pilgrims
  // — live and accurate, computed via index seeks on trip_id — rather than
  // the denormalised columns on `trips`, which are not kept in sync by any
  // trigger and were rendering as 0 / stale.
  // Used by: reizen list page, kortingscodes page, organisator dashboard.
  async getSummaryByOrganizationId(organizationId: string): Promise<Trip[]> {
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
        guides_info,
        groups(count),
        trip_pilgrims(count),
        trip_accommodations(id, city, check_in_date, check_out_date),
        lead_guide:guides!trips_lead_guide_id_fkey(id, first_name, last_name)
      `,
      )
      .eq('organization_id', organizationId)
      .order('start_date', { ascending: false });

    if (error) {
      console.error('Error fetching trip summaries:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    type SummaryRow = {
      guides_info: string | null;
      lead_guide:
        | { first_name: string; last_name: string }
        | { first_name: string; last_name: string }[]
        | null;
      groups: { count: number }[] | null;
      trip_pilgrims: { count: number }[] | null;
      [key: string]: unknown;
    };

    return (data || []).map((row) => {
      // The Supabase-generated type expresses the FK join as an array. For
      // this FK the join is always single-row, so we read the first element.
      const trip = row as unknown as SummaryRow;
      const guide = Array.isArray(trip.lead_guide) ? trip.lead_guide[0] : trip.lead_guide;
      return {
        ...trip,
        guides_info: trip.guides_info ?? (guide ? `${guide.first_name} ${guide.last_name}` : null),
        pilgrim_count: trip.trip_pilgrims?.[0]?.count ?? 0,
        group_count: trip.groups?.[0]?.count ?? 0,
      };
    }) as unknown as Trip[];
  },

  async getByOrganizationId(organizationId: string): Promise<Trip[]> {
    const { data, error } = await supabase
      .from('trips')
      .select(
        `
        *,
        lead_guide:guides!trips_lead_guide_id_fkey(id, first_name, last_name),
        trip_pilgrims(id),
        groups(id),
        trip_accommodations(id, city, check_in_date, check_out_date)
      `,
      )
      .eq('organization_id', organizationId)
      .order('start_date', { ascending: false });

    if (error) {
      console.error('Error fetching trips:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return (data || []).map((trip) => ({
      ...trip,
      guides_info: trip.lead_guide
        ? `${trip.lead_guide.first_name} ${trip.lead_guide.last_name}`
        : null,
      pilgrim_count: trip.trip_pilgrims ? trip.trip_pilgrims.length : 0,
      group_count: trip.groups ? trip.groups.length : 0,
    })) as Trip[];
  },

  async getById(tripId: string): Promise<Trip> {
    const { data, error } = await supabase.from('trips').select('*').eq('id', tripId).single();

    if (error) {
      console.error('Error fetching trip:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Trip;
  },

  async create(organizationId: string, formData: TripFormData): Promise<Trip> {
    try {
      const activeTripsCount = await this.getActiveTripsCount(organizationId);
      await checkTripLimit(organizationId, activeTripsCount);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('TRIP_LIMIT_REACHED')) {
        throw error;
      }
      console.error('Error checking trip limit:', error);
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
    const isArchived = await this.isArchived(tripId);

    if (isArchived) {
      const allowedFields = ['start_date', 'end_date'];
      const formDataKeys = Object.keys(formData);
      const hasOnlyAllowedFields = formDataKeys.every((key) => allowedFields.includes(key));

      if (!hasOnlyAllowedFields) {
        throw new Error(
          'Cannot update trip: trip is archived. Only start_date and end_date can be updated.',
        );
      }
    }

    const { data, error } = await supabase
      .from('trips')
      .update({ ...formData, updated_at: new Date().toISOString() })
      .eq('id', tripId)
      .select()
      .single();

    if (error) {
      console.error('Error updating trip:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Trip;
  },

  async delete(tripId: string): Promise<boolean> {
    const { error } = await supabase.from('trips').delete().eq('id', tripId);

    if (error) {
      console.error('Error deleting trip:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return true;
  },

  async removePilgrimFromTrip(tripId: string, pilgrimId: string): Promise<boolean> {
    const isArchived = await this.isArchived(tripId);
    if (isArchived) {
      throw new Error('Cannot remove pilgrim from trip: trip is archived');
    }

    await removePilgrimFromRooms(pilgrimId);
    await removePilgrimFromGroups(tripId, pilgrimId);

    const { error } = await supabase
      .from('trip_pilgrims')
      .delete()
      .eq('trip_id', tripId)
      .eq('pilgrim_id', pilgrimId);

    if (error) {
      console.error('Error removing pilgrim from trip:', error);
      throw new Error(`Database error: ${error.message}`);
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
      console.error('Error fetching trip stats:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return {
      total: data.length,
      planned: data.filter((trip) => trip.status === 'planned').length,
      on_trip: data.filter((trip) => trip.status === 'on_trip').length,
      archived: data.filter((trip) => trip.status === TRIP_ARCHIVED_STATUS).length,
    };
  },

  async getActiveCount(): Promise<number> {
    const { count, error } = await supabase
      .from('trips')
      .select('*', { count: 'exact', head: true })
      .in('status', ['planned', 'on_trip']);

    if (error) {
      console.error('Supabase error:', error);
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

    return (await response.json()) as TripWithDetails;
  },

  async createFlight(
    tripId: string,
    flightData: Omit<TripFlight, 'id' | 'trip_id' | 'created_at' | 'updated_at'>,
  ): Promise<TripFlight> {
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
      console.error('Error creating flight:', error);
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
      console.error('Error creating accommodation:', error);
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
      console.error('Error creating transport:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripTransport;
  },

  async updateFlight(
    flightId: string,
    flightData: Partial<Omit<TripFlight, 'id' | 'trip_id' | 'created_at' | 'updated_at'>>,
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
      throw new Error('Cannot update flight: trip is archived');
    }

    const { data, error } = await supabase
      .from('trip_flights')
      .update({ ...flightData, updated_at: new Date().toISOString() })
      .eq('id', flightId)
      .select()
      .single();

    if (error) {
      console.error('Error updating flight:', error);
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
      .select('trip_id')
      .eq('id', accommodationId)
      .single();

    if (fetchError || !accommodation) {
      throw new Error(`Accommodation not found: ${fetchError?.message}`);
    }

    const isArchived = await this.isArchived(accommodation.trip_id);
    if (isArchived) {
      throw new Error('Cannot update accommodation: trip is archived');
    }

    const { data, error } = await supabase
      .from('trip_accommodations')
      .update({ ...accommodationData, updated_at: new Date().toISOString() })
      .eq('id', accommodationId)
      .select()
      .single();

    if (error) {
      console.error('Error updating accommodation:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripAccommodation;
  },

  async deleteAccommodation(accommodationId: string): Promise<void> {
    const { data: accommodation, error: fetchError } = await supabase
      .from('trip_accommodations')
      .select('trip_id')
      .eq('id', accommodationId)
      .single();

    if (fetchError || !accommodation) {
      throw new Error(`Accommodation not found: ${fetchError?.message}`);
    }

    const isArchived = await this.isArchived(accommodation.trip_id);
    if (isArchived) {
      throw new Error('Cannot delete accommodation: trip is archived');
    }

    const { error } = await supabase.from('trip_accommodations').delete().eq('id', accommodationId);

    if (error) {
      console.error('Error deleting accommodation:', error);
      throw new Error(`Database error: ${error.message}`);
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
      throw new Error('Cannot update transport: trip is archived');
    }

    const { data, error } = await supabase
      .from('trip_transport')
      .update({ ...transportData, updated_at: new Date().toISOString() })
      .eq('id', transportId)
      .select()
      .single();

    if (error) {
      console.error('Error updating transport:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as TripTransport;
  },

  async updateSettings(tripId: string, settingsData: TripSettingsData): Promise<Trip> {
    const isArchived = await this.isArchived(tripId);
    if (isArchived) {
      throw new Error('Cannot update trip settings: trip is archived');
    }

    const { data, error } = await supabase
      .from('trips')
      .update({ ...settingsData, updated_at: new Date().toISOString() })
      .eq('id', tripId)
      .select()
      .single();

    if (error) {
      console.error('Error updating trip settings:', error);
      throw new Error(`Database error: ${error.message}`);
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
      console.error('Error fetching trip:', tripError);
      throw new Error('Database error: Could not find trip');
    }

    const { data, error } = await supabase
      .from('trip_pilgrims')
      .insert({ trip_id: tripId, pilgrim_id: pilgrimId })
      .select()
      .single();

    if (error) {
      console.error('Error adding pilgrim to trip:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    await updatePilgrimStatusAfterTripAdd(pilgrimId, tripData.organization_id);

    return data;
  },
};

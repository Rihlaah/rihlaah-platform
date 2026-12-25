'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { tripService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { fetchBookedPersonTypeLabels } from '@/lib/repositories/booked-person-type-repository';
import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import { TRIP_CREATE_FAILED_MESSAGE } from '@/lib/services/trip/trip-refusals';
import { supabase } from '@/lib/supabase/client';
import { type TripType, UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';

import type { PersonTypeConfig } from '@/lib/types/person-type';

type QueryClientInstance = ReturnType<typeof useQueryClient>;

interface TripWriteContext {
  tripId: string;
  organizationId: string;
}

// query-keys.ts exposes a single list/detail key per entity. `getByOrganizationId`
// and `getById` return richer projections than the canonical summary/detail
// queries, so we extend the closest factory key with a leaf discriminator to
// avoid clobbering each other's cache. Prefix invalidation (trips.list /
// trips.detail / trips.root) still matches these extended keys.
const tripFullListKey = (organizationId: string) =>
  [...queryKeys.trips.list(organizationId), 'full'] as const;
const tripBasicDetailKey = (tripId: string) =>
  [...queryKeys.trips.detail(tripId), 'basic'] as const;
const tripStatsKey = (organizationId: string) =>
  [...queryKeys.trips.list(organizationId), 'stats'] as const;
// Card #766: the Hajj trips are a second list under the same prefix.
const tripSummaryKey = (organizationId: string, type: TripType) =>
  type === UMRAH_TRIP_TYPE
    ? queryKeys.trips.list(organizationId)
    : ([...queryKeys.trips.list(organizationId), type] as const);
const tripPersonTypesKey = (tripId: string) =>
  [...queryKeys.trips.detail(tripId), 'person-types'] as const;

// ============================================================
// Invalidation helpers (per src/hooks/queries/README.md map)
// ============================================================

function invalidateTripCreate(queryClient: QueryClientInstance, organizationId: string): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.list(organizationId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.activeCount(organizationId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.plans.limits(organizationId) });
}

function invalidateTripWrite(queryClient: QueryClientInstance, context: TripWriteContext): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.detail(context.tripId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.list(context.organizationId) });
}

function invalidateAccommodationWrite(
  queryClient: QueryClientInstance,
  context: TripWriteContext,
): void {
  invalidateTripWrite(queryClient, context);
  queryClient.invalidateQueries({ queryKey: queryKeys.rooms.root });
}

function invalidateTripDelete(queryClient: QueryClientInstance, tripId: string): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.root });
  queryClient.invalidateQueries({ queryKey: queryKeys.groups.byTrip(tripId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.rooms.root });
  queryClient.invalidateQueries({ queryKey: queryKeys.bookings.root });
  queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.root });
}

function invalidateSchedule(queryClient: QueryClientInstance, tripId: string): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.schedule(tripId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.alerts.root });
}

function invalidateRefreshGroups(queryClient: QueryClientInstance, tripId: string): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.groups.byTrip(tripId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.detail(tripId) });
}

// ============================================================
// Query hooks
// ============================================================

/** Lightweight trip list for the reizen overview (getSummaryByOrganizationId). */
export function useTripSummaries(organizationId: string, type: TripType = UMRAH_TRIP_TYPE) {
  return useQuery({
    queryKey: tripSummaryKey(organizationId, type),
    queryFn: () => tripService.getSummaryByOrganizationId(organizationId, type),
    staleTime: staleTimes.standard,
    enabled: !!organizationId,
  });
}

/** Full trip list used by booking filter dropdowns (getByOrganizationId). */
export function useTripList(organizationId: string) {
  return useQuery({
    queryKey: tripFullListKey(organizationId),
    queryFn: () => tripService.getByOrganizationId(organizationId),
    staleTime: staleTimes.standard,
    enabled: !!organizationId,
  });
}

/** Single trip row (getById). */
export function useTrip(tripId: string) {
  return useQuery({
    queryKey: tripBasicDetailKey(tripId),
    queryFn: () => tripService.getById(tripId),
    staleTime: staleTimes.standard,
    enabled: !!tripId,
  });
}

/** Full trip dashboard payload (getWithDetails). */
export function useTripDetails(tripId: string) {
  return useQuery({
    queryKey: queryKeys.trips.detail(tripId),
    queryFn: () => tripService.getWithDetails(tripId),
    staleTime: staleTimes.standard,
    enabled: !!tripId,
  });
}

/** Count of active trips for a plan-limit check (getActiveTripsCount). */
export function useActiveTripsCount(organizationId: string) {
  return useQuery({
    queryKey: queryKeys.trips.activeCount(organizationId),
    queryFn: () => tripService.getActiveTripsCount(organizationId),
    staleTime: staleTimes.standard,
    enabled: !!organizationId,
  });
}

/** Trip status breakdown for the organizer (getStats). */
export function useTripStats(organizationId: string) {
  return useQuery({
    queryKey: tripStatsKey(organizationId),
    queryFn: () => tripService.getStats(organizationId),
    staleTime: staleTimes.standard,
    enabled: !!organizationId,
  });
}

// ---- Sub-resource fetchers (verbatim from reizen/[id]/page.tsx) ----

async function fetchTripSchedule(tripId: string) {
  const response = await fetch(`/api/trips/${tripId}/schedule`);
  const data = await response.json();
  return data.activities ?? null;
}

async function fetchRoomOccupancy(tripId: string) {
  const response = await fetch(`/api/trips/${tripId}/room-occupancy`);
  const data = await response.json();
  return data.success ? data : { accommodations: [] };
}

async function fetchMedicalNeeds(tripId: string) {
  const response = await fetch(`/api/trips/${tripId}/medical-needs`);
  const data = await response.json();
  return data.success ? data : null;
}

/** Trip schedule activities (GET /api/trips/[id]/schedule). */
export function useTripSchedule(tripId: string) {
  return useQuery({
    queryKey: queryKeys.trips.schedule(tripId),
    queryFn: () => fetchTripSchedule(tripId),
    staleTime: staleTimes.standard,
    enabled: !!tripId,
  });
}

/** Room occupancy (GET /api/trips/[id]/room-occupancy) — volatile tier. */
export function useRoomOccupancy(tripId: string) {
  return useQuery({
    queryKey: queryKeys.trips.occupancy(tripId),
    queryFn: () => fetchRoomOccupancy(tripId),
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
    enabled: !!tripId,
  });
}

/** Medical needs (GET /api/trips/[id]/medical-needs). */
export function useMedicalNeeds(tripId: string) {
  return useQuery({
    queryKey: queryKeys.trips.medicalNeeds(tripId),
    queryFn: () => fetchMedicalNeeds(tripId),
    staleTime: staleTimes.standard,
    enabled: !!tripId,
  });
}

/** The trip's person types plus the label every booked pilgrim travels under. */
export interface TripPersonTypes {
  personTypes: PersonTypeConfig[];
  personTypeLabelByPilgrimId: Map<string, string | null>;
}

export const EMPTY_TRIP_PERSON_TYPES: TripPersonTypes = {
  personTypes: [],
  personTypeLabelByPilgrimId: new Map(),
};

async function fetchTripPersonTypes(
  organizationId: string,
  tripId: string,
): Promise<TripPersonTypes> {
  const [personTypes, personTypeLabelByPilgrimId] = await Promise.all([
    fetchPersonTypesForTrip(supabase, organizationId, tripId),
    fetchBookedPersonTypeLabels(supabase, tripId),
  ]);
  return { personTypes, personTypeLabelByPilgrimId };
}

/**
 * Person-type configuration resolved for a trip, joined with what each
 * pilgrim booked — what the kamerindeling needs to name the occupants that
 * take no bed instead of calling all of them babies.
 */
export function useTripPersonTypes(organizationId: string | undefined, tripId: string) {
  return useQuery({
    queryKey: tripPersonTypesKey(tripId),
    queryFn: () => fetchTripPersonTypes(organizationId ?? '', tripId),
    staleTime: staleTimes.standard,
    enabled: !!organizationId && !!tripId,
  });
}

// ============================================================
// Mutation hooks
// ============================================================

type CreateTripVariables = {
  organizationId: string;
  formData: Parameters<typeof tripService.create>[1];
};

// A network failure surfaces as a browser-specific English TypeError; the
// organiser gets the friendly Dutch text instead (card #662).
async function fetchCreateTrip(accessToken: string, body: CreateTripVariables): Promise<Response> {
  try {
    return await fetch('/api/trips', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(TRIP_CREATE_FAILED_MESSAGE);
  }
}

// Verbatim from reizen/nieuw/page.tsx: POST /api/trips with a Bearer token.
async function postTrip({ organizationId, formData }: CreateTripVariables) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('No session found');
  }

  const response = await fetchCreateTrip(session.access_token, { organizationId, formData });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.error || 'Failed to create trip');
  }

  const result = await response.json();
  return result.trip;
}

/** Create a trip (POST /api/trips). */
export function useCreateTrip() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postTrip,
    onSuccess: (_data, variables) => invalidateTripCreate(queryClient, variables.organizationId),
  });
}

/** Update a trip's basic info (tripService.update). */
export function useUpdateTrip(context: TripWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (formData: Parameters<typeof tripService.update>[1]) =>
      tripService.update(context.tripId, formData),
    onSuccess: () => invalidateTripWrite(queryClient, context),
  });
}

/** Delete a trip (tripService.delete). */
export function useDeleteTrip() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tripId: string) => tripService.delete(tripId),
    onSuccess: (_data, tripId) => invalidateTripDelete(queryClient, tripId),
  });
}

/** Create a flight (tripService.createFlight). */
export function useCreateFlight(context: TripWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof tripService.createFlight>) =>
      tripService.createFlight(...args),
    onSuccess: () => invalidateTripWrite(queryClient, context),
  });
}

/** Update a flight (tripService.updateFlight). */
export function useUpdateFlight(context: TripWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof tripService.updateFlight>) =>
      tripService.updateFlight(...args),
    onSuccess: () => invalidateTripWrite(queryClient, context),
  });
}

/** Create an accommodation (tripService.createAccommodation). */
export function useCreateAccommodation(context: TripWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof tripService.createAccommodation>) =>
      tripService.createAccommodation(...args),
    onSuccess: () => invalidateAccommodationWrite(queryClient, context),
  });
}

/** Update an accommodation (tripService.updateAccommodation). */
export function useUpdateAccommodation(context: TripWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof tripService.updateAccommodation>) =>
      tripService.updateAccommodation(...args),
    onSuccess: () => invalidateAccommodationWrite(queryClient, context),
  });
}

/** Delete an accommodation (tripService.deleteAccommodation). */
export function useDeleteAccommodation(context: TripWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (accommodationId: string) => tripService.deleteAccommodation(accommodationId),
    onSuccess: () => invalidateAccommodationWrite(queryClient, context),
  });
}

/** Create a transport leg (tripService.createTransport). */
export function useCreateTransport(context: TripWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof tripService.createTransport>) =>
      tripService.createTransport(...args),
    onSuccess: () => invalidateTripWrite(queryClient, context),
  });
}

/** Update a transport leg (tripService.updateTransport). */
export function useUpdateTransport(context: TripWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof tripService.updateTransport>) =>
      tripService.updateTransport(...args),
    onSuccess: () => invalidateTripWrite(queryClient, context),
  });
}

// ---- Schedule mutations (verbatim from components/ui/TripSchedule.tsx) ----

interface ScheduleActivityInput {
  date: string;
  time: string;
  name: string;
  description: string;
  is_manual?: boolean;
  /** IANA zone of the place where the activity happens. */
  time_zone?: string | null;
}

async function createScheduleActivity(tripId: string, activity: ScheduleActivityInput) {
  const response = await fetch(`/api/trips/${tripId}/schedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...activity, trip_id: tripId }),
  });
  if (!response.ok) {
    throw new Error('Failed to create activity');
  }
  const data = await response.json();
  return data.activity;
}

async function updateScheduleActivity(
  tripId: string,
  activity: ScheduleActivityInput & { id: string },
) {
  const response = await fetch(`/api/trips/${tripId}/schedule/${activity.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(activity),
  });
  if (!response.ok) {
    throw new Error('Failed to update activity');
  }
}

async function deleteScheduleActivity(tripId: string, activityId: string) {
  const response = await fetch(`/api/trips/${tripId}/schedule/${activityId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error('Failed to delete activity');
  }
}

/** Create a schedule activity (POST /api/trips/[id]/schedule). */
export function useCreateActivity(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (activity: ScheduleActivityInput) => createScheduleActivity(tripId, activity),
    onSuccess: () => invalidateSchedule(queryClient, tripId),
  });
}

/** Update a schedule activity (PUT /api/trips/[id]/schedule/[activityId]). */
export function useUpdateActivity(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (activity: ScheduleActivityInput & { id: string }) =>
      updateScheduleActivity(tripId, activity),
    onSuccess: () => invalidateSchedule(queryClient, tripId),
  });
}

/** Delete a schedule activity (DELETE /api/trips/[id]/schedule/[activityId]). */
export function useDeleteActivity(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (activityId: string) => deleteScheduleActivity(tripId, activityId),
    onSuccess: () => invalidateSchedule(queryClient, tripId),
  });
}

// ---- Refresh groups (verbatim from reizen/[id]/page.tsx) ----

async function postRefreshGroups(tripId: string) {
  const response = await fetch(`/api/trips/${tripId}/refresh-groups`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to refresh groups');
  }
  return response.json();
}

/** Rebuild a trip's groups (POST /api/trips/[id]/refresh-groups). */
export function useRefreshGroups(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => postRefreshGroups(tripId),
    onSuccess: () => invalidateRefreshGroups(queryClient, tripId),
  });
}

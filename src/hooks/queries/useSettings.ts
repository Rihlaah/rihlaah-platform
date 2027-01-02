'use client';

import { useMemo } from 'react';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { tripSettingsService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';
import { withFunctionRegion } from '@/lib/supabase/function-region';
import { tripScheduleSettingsOf } from '@/lib/utils/trip-schedule-settings';

import type { RoomCountMode, TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

type QueryClientInstance = ReturnType<typeof useQueryClient>;

// ============================================================
// Trip settings (STATIC tier — admin-edited reference data)
// ============================================================

/**
 * Trip settings for an organization. Wraps `getOrCreate` to match the
 * trip default settings page (it lazily creates a default row when missing);
 * `getByOrganizationId` is the pure-read alternative that throws when absent.
 */
export function useTripSettings(organizationId: string) {
  return useQuery({
    queryKey: queryKeys.settings.trip(organizationId),
    queryFn: () => tripSettingsService.getOrCreate(organizationId),
    staleTime: staleTimes.static,
    enabled: !!organizationId,
  });
}

export interface NewTripSettings {
  schedule: TripScheduleSettings;
  roomCountMode: RoomCountMode;
}

/**
 * What a new trip starts from (cards #853, #854): the organization's times and who decides the
 * number of rooms. A pure read, keyed under the trip settings so that saving those refreshes it;
 * an organization without settings gets the defaults.
 */
export function useNewTripSettings(organizationId: string | undefined): NewTripSettings {
  const { data } = useQuery({
    queryKey: queryKeys.settings.newTrip(organizationId ?? ''),
    queryFn: () => tripSettingsService.findByOrganizationId(organizationId as string),
    staleTime: staleTimes.static,
    enabled: !!organizationId,
  });
  return useMemo(
    () => ({
      schedule: tripScheduleSettingsOf(data),
      roomCountMode: data?.room_count_mode === 'fixed' ? 'fixed' : 'from_bookings',
    }),
    [data],
  );
}

/** Save trip settings (tripSettingsService.update). */
export function useUpdateTripSettings(organizationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof tripSettingsService.update>) =>
      tripSettingsService.update(...args),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.trip(organizationId) }),
  });
}

// ============================================================
// Org booking settings (STATIC tier)
// Edge-function fetch helpers copied verbatim from
// boekingen/instellingen/page.tsx (page-local, not exported).
// ============================================================

function buildEdgeFunctionUrl(path: string): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
  }
  return `${supabaseUrl.replace(/\/$/, '')}${path}`;
}

async function getAccessToken(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('No session found');
  }
  return session.access_token;
}

async function extractApiErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const errorData = await response.json();
    return (errorData.error?.message as string) || fallback;
  } catch {
    return `HTTP ${response.status}: ${response.statusText}`;
  }
}

const ORG_BOOKING_SETTINGS_PATH = '/functions/v1/organizer-settings-booking';

async function fetchOrgBookingSettings(organizationId: string) {
  const accessToken = await getAccessToken();
  const params = new URLSearchParams({ organization_id: organizationId });
  const url = withFunctionRegion(`${buildEdgeFunctionUrl(ORG_BOOKING_SETTINGS_PATH)}?${params}`);
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    const errorMessage = await extractApiErrorMessage(response, 'Failed to load settings');
    throw new Error(errorMessage);
  }
  const data = await response.json();
  return data.data ?? {};
}

async function saveOrgBookingSettings(organizationId: string, payload: unknown) {
  const accessToken = await getAccessToken();
  const params = new URLSearchParams({ organization_id: organizationId });
  const url = withFunctionRegion(`${buildEdgeFunctionUrl(ORG_BOOKING_SETTINGS_PATH)}?${params}`);
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorMessage = await extractApiErrorMessage(response, 'Failed to save settings');
    throw new Error(errorMessage);
  }
  const data = await response.json();
  return data.data;
}

// Verbatim from boekingen/instellingen/page.tsx: POST FormData to an
// /api/upload/organization-* route.
async function uploadImageToApi(apiPath: string, formData: FormData): Promise<string> {
  const response = await fetch(apiPath, { method: 'POST', body: formData });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error((errorData.error as string) || 'Upload mislukt');
  }

  const data = await response.json();
  return data.url as string;
}

// Returned (not fire-and-forget) so a save resolves only once the fresh settings are cached:
// the next section edit copies them, and stale ones would overwrite what was just saved.
function invalidateOrgBookingSettings(
  queryClient: QueryClientInstance,
  organizationId: string,
): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: queryKeys.settings.orgBooking(organizationId) });
}

/** Organization booking settings (GET edge function organizer-settings-booking). */
export function useOrgBookingSettings(organizationId: string) {
  return useQuery({
    queryKey: queryKeys.settings.orgBooking(organizationId),
    queryFn: () => fetchOrgBookingSettings(organizationId),
    staleTime: staleTimes.static,
    enabled: !!organizationId,
  });
}

/** Save org booking settings. Caller passes the already-built payload. */
export function useUpdateOrgBookingSettings(organizationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: unknown) => saveOrgBookingSettings(organizationId, payload),
    onSuccess: () => invalidateOrgBookingSettings(queryClient, organizationId),
  });
}

/** Upload an org branding image (logo/header) to an /api/upload route. */
export function useUploadOrgBrandingImage(organizationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { apiPath: string; formData: FormData }) =>
      uploadImageToApi(vars.apiPath, vars.formData),
    onSuccess: () => invalidateOrgBookingSettings(queryClient, organizationId),
  });
}

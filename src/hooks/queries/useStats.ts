'use client';

import { useQuery } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';

type DateRangeFilters = {
  start: string;
  end: string;
};

type AnalyticsParams = {
  tripIds: string[];
  start: string;
  end: string;
};

interface BookingAnalyticsResult {
  funnel: unknown;
  devices: unknown;
  roomInterest: unknown;
  timeToConvert: unknown;
}

async function getAccessToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

function buildOrganizerHeaders(accessToken: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
  const organizationId = getCurrentOrganizationId();
  if (organizationId) {
    headers['X-Organization-Id'] = organizationId;
  }
  return headers;
}

async function fetchOrganizerStatistics({ start, end }: DateRangeFilters): Promise<unknown> {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    throw new Error('No session found');
  }
  const response = await fetch(
    `/api/organizer/statistieken?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`,
    { headers: buildOrganizerHeaders(accessToken) },
  );
  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errorData.error ?? `HTTP ${response.status}`);
  }
  return response.json();
}

async function fetchBookingAnalytics({
  tripIds,
  start,
  end,
}: AnalyticsParams): Promise<BookingAnalyticsResult> {
  const params = { p_trip_ids: tripIds, p_start_date: start, p_end_date: end };
  const { data: funnel, error: funnelError } = await supabase.rpc('get_analytics_funnel', params);
  if (funnelError) {
    throw funnelError;
  }
  const { data: devices, error: deviceError } = await supabase.rpc('get_analytics_devices', params);
  if (deviceError) {
    throw deviceError;
  }
  const { data: roomInterest } = await supabase.rpc('get_room_interest_stats', params);
  const { data: timeToConvert } = await supabase.rpc('get_time_to_convert', params);
  return { funnel, devices, roomInterest, timeToConvert };
}

async function fetchWeather(): Promise<unknown> {
  const response = await fetch('/api/weather');
  const result = (await response.json()) as { success: boolean; data?: unknown };
  if (!result.success) {
    throw new Error('Fout bij ophalen van weergegevens');
  }
  return result.data;
}

async function fetchDashboardTrips(organizationId: string): Promise<unknown> {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    throw new Error('No session found');
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'X-Organization-Id': organizationId,
  };
  const response = await fetch('/api/organizer/dashboard-trips', { headers });
  if (!response.ok) {
    throw new Error('Fout bij ophalen van reizen');
  }
  return response.json();
}

// ── Queries ──────────────────────────────────────────────────────────────────

/** Organizer booking statistics for a date range. Volatile. */
export function useOrganizerStatistics(organizationId: string | null, filters: DateRangeFilters) {
  return useQuery({
    queryKey: queryKeys.stats.organizer(organizationId ?? '', filters),
    queryFn: () => fetchOrganizerStatistics(filters),
    enabled: !!organizationId,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

/** Booking-funnel analytics RPCs for a set of trips. Volatile. */
export function useBookingAnalytics(organizationId: string | null, params: AnalyticsParams) {
  return useQuery({
    queryKey: queryKeys.stats.bookingAnalytics(organizationId ?? '', params),
    queryFn: () => fetchBookingAnalytics(params),
    enabled: !!organizationId && params.tripIds.length > 0,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

/** Weather + Hijri date for the organizer dashboard header. */
export function useWeather() {
  return useQuery({
    queryKey: queryKeys.weather.root,
    queryFn: fetchWeather,
    staleTime: staleTimes.static,
  });
}

/** Trip summaries for the organizer dashboard (same shape as trips list). */
export function useDashboardTrips(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.trips.list(organizationId ?? ''),
    queryFn: () => fetchDashboardTrips(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.standard,
  });
}

'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { fetchHajjDashboard } from '@/lib/repositories/hajj-dashboard-client';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

import type {
  HajjRegistrationDetail,
  HajjRegistrationListResult,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #683: reads of the organiser Hajj dashboard. The data holds personal details, so a list is
// always refetched when the page opens (`volatile`); the module flag may be cached longer.

const HAJJ_API = '/api/organizer/hajj';

export interface HajjListFilters {
  season: string | null;
  search: string;
  page: number;
}

function listUrl(filters: HajjListFilters): string {
  const params = new URLSearchParams();
  if (filters.season) {
    params.set('season', filters.season);
  }
  if (filters.search) {
    params.set('q', filters.search);
  }
  params.set('page', String(filters.page));
  return `${HAJJ_API}/registrations?${params.toString()}`;
}

export function useHajjRegistrations(filters: HajjListFilters) {
  const organizationId = getCurrentOrganizationId() ?? '';
  return useQuery({
    queryKey: queryKeys.hajjDashboard.list(organizationId, { ...filters }),
    queryFn: () => fetchHajjDashboard<HajjRegistrationListResult>(listUrl(filters)),
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useHajjRegistration(registrationId: string) {
  const organizationId = getCurrentOrganizationId() ?? '';
  return useQuery({
    queryKey: queryKeys.hajjDashboard.detail(organizationId, registrationId),
    queryFn: () =>
      fetchHajjDashboard<HajjRegistrationDetail>(
        `${HAJJ_API}/registrations/${encodeURIComponent(registrationId)}`,
      ),
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
    retry: false,
  });
}

/** Whether the current organisation has the Hajj module on; false until it is known. */
export function useHajjModuleEnabled(enabled: boolean): boolean {
  const organizationId = getCurrentOrganizationId() ?? '';
  const { data } = useQuery({
    queryKey: queryKeys.hajjDashboard.module(organizationId),
    queryFn: () => fetchHajjDashboard<{ enabled: boolean }>(`${HAJJ_API}/module`),
    staleTime: staleTimes.session,
    enabled,
    retry: false,
  });
  return data?.enabled === true;
}

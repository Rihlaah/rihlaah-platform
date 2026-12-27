'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { fetchHajjDashboard } from '@/lib/repositories/hajj-dashboard-client';
import {
  fetchRegistrationPage,
  type HajjListFilters,
} from '@/lib/repositories/hajj-registration-list-client';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #683: reads of the organiser Hajj dashboard. The data holds personal details, so a list is
// always refetched when the page opens (`volatile`); the module flag may be cached longer.

const HAJJ_API = '/api/organizer/hajj';

export function useHajjRegistrations(filters: HajjListFilters) {
  const organizationId = getCurrentOrganizationId() ?? '';
  return useQuery({
    queryKey: queryKeys.hajjDashboard.list(organizationId, { ...filters }),
    queryFn: () => fetchRegistrationPage(filters),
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

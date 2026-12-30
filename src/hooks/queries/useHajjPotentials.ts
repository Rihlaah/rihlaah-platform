'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { fetchHajjDashboard } from '@/lib/repositories/hajj-dashboard-client';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

import type {
  HajjPotentialDetail,
  HajjPotentialListResult,
} from '@/lib/services/hajj-potentials/potential-types';
import type { HajjPotentialsState } from '@/lib/utils/hajj-dashboard-paths';

// Card #860: reads of the potentials. Visitors keep typing, so both are read again when the page
// opens or gets the focus back.

export const HAJJ_POTENTIALS_API = '/api/organizer/hajj/potentials';

export function potentialApiPath(potentialId: string): string {
  return `${HAJJ_POTENTIALS_API}/${encodeURIComponent(potentialId)}`;
}

function listPath({ season, search, tab, page }: Required<HajjPotentialsState>): string {
  const params = new URLSearchParams();
  if (season) {
    params.set('season', season);
  }
  if (search) {
    params.set('q', search);
  }
  if (tab !== 'all') {
    params.set('status', tab);
  }
  params.set('page', String(page));
  return `${HAJJ_POTENTIALS_API}?${params.toString()}`;
}

const FRESH = {
  staleTime: staleTimes.volatile,
  refetchOnMount: 'always',
  refetchOnWindowFocus: 'always',
  retry: false,
} as const;

export function useHajjPotentials(state: Required<HajjPotentialsState>) {
  const organizationId = getCurrentOrganizationId() ?? '';
  return useQuery({
    ...FRESH,
    queryKey: queryKeys.hajjDashboard.potentialList(organizationId, { ...state }),
    queryFn: () => fetchHajjDashboard<HajjPotentialListResult>(listPath(state)),
    placeholderData: keepPreviousData,
  });
}

/** `isGone`: it was deleted or moved, so it is not asked for again. */
export function useHajjPotential(potentialId: string, isGone: boolean) {
  const organizationId = getCurrentOrganizationId() ?? '';
  return useQuery({
    ...FRESH,
    queryKey: queryKeys.hajjDashboard.potentialDetail(organizationId, potentialId),
    queryFn: () => fetchHajjDashboard<HajjPotentialDetail>(potentialApiPath(potentialId)),
    enabled: !isGone,
  });
}

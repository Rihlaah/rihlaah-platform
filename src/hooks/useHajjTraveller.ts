'use client';

import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { fetchHajjDashboard } from '@/lib/repositories/hajj-dashboard-client';

import type { HajjTravellerInfo } from '@/lib/services/hajj-conversion/conversion-types';

// Card #773: before a pilgrim leaves a hajj trip, whether they came through a registration.

export function hajjTravellerPath(tripId: string, pilgrimId: string): string {
  return `/api/organizer/hajj/trips/${encodeURIComponent(tripId)}/travellers/${encodeURIComponent(pilgrimId)}`;
}

export type HajjTravellerState =
  /** The normal removal dialog applies. */
  | { kind: 'normal' }
  | { kind: 'checking' }
  | { kind: 'failed' }
  | { kind: 'hajj'; lastTraveller: boolean };

/** `tripId` is null on a trip that is no hajj trip; `pilgrimId` while nobody is being removed. */
export function useHajjTraveller(
  tripId: string | null,
  pilgrimId: string | null,
): HajjTravellerState {
  const enabled = Boolean(tripId && pilgrimId);
  const { data, isError } = useQuery({
    queryKey: queryKeys.hajjDashboard.traveller(tripId ?? '', pilgrimId ?? ''),
    queryFn: () =>
      fetchHajjDashboard<HajjTravellerInfo>(hajjTravellerPath(tripId ?? '', pilgrimId ?? '')),
    enabled,
    // Asked again for every removal: the others of the registration may have left meanwhile.
    gcTime: 0,
    retry: false,
  });
  if (!enabled) {
    return { kind: 'normal' };
  }
  if (isError) {
    return { kind: 'failed' };
  }
  if (!data) {
    return { kind: 'checking' };
  }
  return data.hajjTraveller
    ? { kind: 'hajj', lastTraveller: data.lastTraveller }
    : { kind: 'normal' };
}

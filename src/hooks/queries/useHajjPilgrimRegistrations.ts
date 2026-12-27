'use client';

import { useQuery } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { fetchHajjRegistrationsOfPilgrim } from '@/lib/repositories/hajj-pilgrim-repository';

/** Card #764: the Hajj registrations a pilgrim was put on a trip from. */
export function useHajjPilgrimRegistrations(pilgrimId: string) {
  return useQuery({
    queryKey: [...queryKeys.pilgrims.detail(pilgrimId), 'hajj-registrations'] as const,
    queryFn: () => fetchHajjRegistrationsOfPilgrim(pilgrimId),
    staleTime: staleTimes.standard,
  });
}

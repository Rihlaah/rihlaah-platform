'use client';

import { useQuery } from '@tanstack/react-query';

const STALE_TIME_MS = 60_000;

async function fetchAwaitingOrganizerIds(): Promise<string[]> {
  const response = await fetch('/api/organizer/organizers/awaiting-activation');
  if (!response.ok) {
    return [];
  }
  const body = (await response.json()) as { organizerIds?: string[] };
  return body.organizerIds ?? [];
}

/** users.id of the organizers that never signed in (they can get the activation mail again). */
export function useOrganizersAwaitingActivation(organizationId: string | null) {
  return useQuery({
    queryKey: ['organizers', 'awaiting-activation', organizationId],
    queryFn: fetchAwaitingOrganizerIds,
    enabled: Boolean(organizationId),
    staleTime: STALE_TIME_MS,
  });
}

'use client';

import { useQuery } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';

async function fetchOwnAppName(organizationId: string): Promise<string | null> {
  const query = new URLSearchParams({ organizationId });
  const response = await fetch(`/api/organizer/own-app?${query}`);
  if (!response.ok) {
    throw new Error(`own-app answered ${response.status}`);
  }
  const body = (await response.json()) as { appName?: string | null };
  return body.appName ?? null;
}

/** The name of the organization's own app; null when it uses the Rihlaah app. */
export function useOwnAppName(organizationId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.organizations.ownApp(organizationId ?? ''),
    queryFn: () => fetchOwnAppName(organizationId ?? ''),
    enabled: Boolean(organizationId),
    staleTime: staleTimes.static,
  });
}

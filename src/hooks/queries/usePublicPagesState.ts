'use client';

import { useQuery } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';

// Card #756: whether Rihlaah hosts the public booking and Hajj pages of the organization. When its
// website runs on the site API it does not, and the dashboard shows a notice where a Rihlaah
// address would be. The browser cannot read `sites`; the server answers one boolean.

const PUBLIC_PAGES_URL = '/api/organizer/public-pages';

/** 'loading' until the server answered; 'on' also when the answer cannot be read. */
export type PublicPagesState = 'loading' | 'on' | 'off';

async function fetchPublicPagesOff(): Promise<boolean> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('No session found');
  }
  const headers: Record<string, string> = { Authorization: `Bearer ${session.access_token}` };
  const organizationId = getCurrentOrganizationId();
  if (organizationId) {
    headers['X-Organization-Id'] = organizationId;
  }
  const response = await fetch(PUBLIC_PAGES_URL, { headers, cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Public pages status failed with ${response.status}`);
  }
  const body = (await response.json()) as { publicPagesOff?: unknown };
  return body.publicPagesOff === true;
}

export function usePublicPagesState(): PublicPagesState {
  const organizationId = getCurrentOrganizationId() ?? '';
  const { data, isPending } = useQuery({
    queryKey: queryKeys.publicPages.byOrganization(organizationId),
    queryFn: fetchPublicPagesOff,
    staleTime: staleTimes.standard,
    retry: false,
  });
  if (isPending) {
    return 'loading';
  }
  return data === true ? 'off' : 'on';
}

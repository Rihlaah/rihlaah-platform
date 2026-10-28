'use client';

import { useQuery } from '@tanstack/react-query';

import { isUnreachableError, SERVER_UNREACHABLE_MESSAGE } from '@/lib/auth/session-guard';
import { userService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';

type CurrentUser = Awaited<ReturnType<typeof userService.getById>>;

async function fetchCurrentUser(organizationId: string | null): Promise<CurrentUser> {
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (isUnreachableError(authError)) {
    throw new Error(SERVER_UNREACHABLE_MESSAGE);
  }
  if (!authUser) {
    return null;
  }
  return userService.getById(authUser.id, organizationId);
}

/**
 * Cached replacement for the per-page auth waterfall
 * (supabase.auth.getUser() → userService.getById(authUser.id, currentOrgId)).
 *
 * `data` is `null` when there is no signed-in user or no matching users row.
 * Do NOT redirect on that directly — `null` is also what a still-restoring
 * session looks like for a tick. Use the guard hook, which only acts on a
 * resolved query and navigates with `replace`:
 *
 *   useDashboardGuard();
 */
export function useCurrentUser() {
  const organizationId = getCurrentOrganizationId();

  return useQuery({
    queryKey: queryKeys.session.user(organizationId),
    queryFn: () => fetchCurrentUser(organizationId),
    staleTime: staleTimes.session,
  });
}

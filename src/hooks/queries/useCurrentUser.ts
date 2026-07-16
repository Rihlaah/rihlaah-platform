'use client';

import { useQuery } from '@tanstack/react-query';

import { userService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';

type CurrentUser = Awaited<ReturnType<typeof userService.getById>>;

async function fetchCurrentUser(organizationId: string | null): Promise<CurrentUser> {
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser) {
    return null;
  }
  return userService.getById(authUser.id, organizationId);
}

/**
 * Cached replacement for the per-page auth waterfall
 * (supabase.auth.getUser() → userService.getById(authUser.id, currentOrgId)).
 *
 * `data` is `null` when there is no signed-in user or no matching users row —
 * redirect decisions stay in the page, exactly as before:
 *
 *   const { data: user, isPending } = useCurrentUser();
 *   useEffect(() => {
 *     if (!isPending && !user) router.push('/login');
 *   }, [isPending, user, router]);
 */
export function useCurrentUser() {
  const organizationId = getCurrentOrganizationId();

  return useQuery({
    queryKey: queryKeys.session.user(organizationId),
    queryFn: () => fetchCurrentUser(organizationId),
    staleTime: staleTimes.session,
  });
}

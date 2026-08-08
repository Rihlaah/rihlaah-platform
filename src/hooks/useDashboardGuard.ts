'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { resolveDashboardGuardRedirect } from '@/lib/auth/dashboard-guard';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';

/**
 * Client-side auth gate for a dashboard page.
 *
 * Every `/dashboard/**` route is already blocked server-side by
 * `src/middleware.ts`, so this is a second gate. It therefore only acts once
 * `useCurrentUser` has *definitively* resolved to "no user", and it navigates
 * with `replace` — a guard decision must never become a back-stack entry, or
 * pressing Back replays it and throws a signed-in user out to /login
 * (Trello #108).
 *
 * @param hasRequiredRole Role-check result for pages that gate on a role.
 *   Omit it on pages that only require a signed-in user.
 */
export function useDashboardGuard(hasRequiredRole = true): void {
  const router = useRouter();
  const { data: user, isPending, isError } = useCurrentUser();

  useEffect(() => {
    const redirectTarget = resolveDashboardGuardRedirect({
      isPending,
      isError,
      user,
      hasRequiredRole,
    });
    if (redirectTarget) {
      router.replace(redirectTarget);
    }
  }, [isPending, isError, user, hasRequiredRole, router]);
}

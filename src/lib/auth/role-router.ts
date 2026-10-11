import { filterWebAccessibleRoles, getPrimaryRole, hasRole } from '@/lib/helpers/role-utils';
import { getCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';

import { resolvePlatformAccess } from './platform-access';
import { getUserData } from './user-data';

import type { UserWithOrganization } from '@/lib/types';

interface AppRouter {
  replace: (path: string) => void;
}

const DASHBOARD_PATHS: Record<string, string> = {
  organizer: '/dashboard/organisator',
  pilgrim: '/dashboard/pilgrim',
};

function getDashboardPath(role: string): string {
  return DASHBOARD_PATHS[role] || '/login';
}

function toRoleList(dbUser: UserWithOrganization): string[] {
  return Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];
}

function resolveActiveRole(dbUser: UserWithOrganization): string {
  const selectedRole = getCurrentRole();
  const webRoles = filterWebAccessibleRoles(toRoleList(dbUser));

  if (selectedRole && webRoles.includes(selectedRole)) {
    return selectedRole;
  }

  return getPrimaryRole(webRoles) ?? 'pilgrim';
}

export async function checkUserRole(requiredRole: string): Promise<UserWithOrganization | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return null;
    }

    const dbUser = await getUserData(user.id);
    if (!dbUser || !hasRole(dbUser.role, requiredRole)) {
      return null;
    }

    return dbUser;
  } catch {
    return null;
  }
}

/**
 * Sends the visitor to the dashboard for their active role.
 *
 * Navigates with `replace`: this is a dispatcher, so the page it forwards from
 * must not stay in the back-stack — Back would land on it and re-dispatch
 * (Trello #108).
 */
export async function redirectToRoleDashboard(router: AppRouter): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace('/login');
      return;
    }

    const dbUser = await getUserData(user.id);
    if (!dbUser) {
      router.replace('/login');
      return;
    }

    const platformAccess = resolvePlatformAccess(toRoleList(dbUser));
    if (!platformAccess.allowed) {
      router.replace(`/login?error=${platformAccess.reason}`);
      return;
    }

    router.replace(getDashboardPath(resolveActiveRole(dbUser)));
  } catch {
    router.replace('/login');
  }
}

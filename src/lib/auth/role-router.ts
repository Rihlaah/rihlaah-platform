import { filterWebAccessibleRoles, getPrimaryRole, hasRole } from '@/lib/helpers/role-utils';
import { getCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';

import {
  ADMIN_ORG_PICKER_PATH,
  MARKETER_HOME_PATH,
  MARKETER_ROLE,
  resolvePlatformAccess,
} from './platform-access';
import { getUserData } from './user-data';

import type { UserWithOrganization } from '@/lib/types';

interface AppRouter {
  replace: (path: string) => void;
}

const DASHBOARD_PATHS: Record<string, string> = {
  organizer: '/dashboard/organisator',
  pilgrim: '/dashboard/pilgrim',
  [MARKETER_ROLE]: MARKETER_HOME_PATH,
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

/** Where a signed-in account lands: admins pick an organization first (#281). */
function resolveDestination(dbUser: UserWithOrganization): string {
  const platformAccess = resolvePlatformAccess(toRoleList(dbUser));
  if (!platformAccess.allowed) {
    return `/login?error=${platformAccess.reason}`;
  }
  if (platformAccess.requiresOrgGrant) {
    return ADMIN_ORG_PICKER_PATH;
  }
  return getDashboardPath(resolveActiveRole(dbUser));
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

    router.replace(resolveDestination(dbUser));
  } catch {
    router.replace('/login');
  }
}

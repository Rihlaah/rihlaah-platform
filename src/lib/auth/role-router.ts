import { filterWebAccessibleRoles, getPrimaryRole, hasRole } from '@/lib/helpers/role-utils';
import { getCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';

import { getUserData } from './user-data';

import type { UserWithOrganization } from '@/lib/types';

interface AppRouter {
  push: (path: string) => void;
}

const DASHBOARD_PATHS: Record<string, string> = {
  admin: '/dashboard/admin',
  organizer: '/dashboard/organisator',
  guide: '/dashboard/guide',
  pilgrim: '/dashboard/pilgrim',
};

function getDashboardPath(role: string): string {
  return DASHBOARD_PATHS[role] || '/login';
}

function resolveActiveRole(dbUser: UserWithOrganization): string {
  const selectedRole = getCurrentRole();
  const roles = Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];
  const webRoles = filterWebAccessibleRoles(roles);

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
  } catch (error: unknown) {
    console.error('Error checking user role:', error);
    return null;
  }
}

export async function redirectToRoleDashboard(router: AppRouter): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.push('/login');
      return;
    }

    const dbUser = await getUserData(user.id);
    if (!dbUser) {
      router.push('/login');
      return;
    }

    const roleToUse = resolveActiveRole(dbUser);
    router.push(getDashboardPath(roleToUse));
  } catch (error: unknown) {
    console.error('Error redirecting to role dashboard:', error);
    router.push('/login');
  }
}

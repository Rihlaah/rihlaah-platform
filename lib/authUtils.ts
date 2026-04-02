import { getPrimaryRole, hasRole } from '../src/lib/helpers/role-utils';
import { getCurrentOrganisatieId } from '../src/lib/storage/organisation-storage';
import { getCurrentRole } from '../src/lib/storage/role-storage';
import { supabase } from '../src/lib/supabase/client';

import type { UserWithOrganisatie } from './types';

/**
 * Get user data, automatically handling multi-org users
 * If user has multiple organisations and one is selected in storage, use that
 * Otherwise, use the standard getById (which will work for single-org users or admins)
 */
export async function getUserData(authUserId: string): Promise<UserWithOrganisatie | null> {
  try {
    // Dynamic import to avoid circular dependencies
    const { userService } = await import('@/lib/database');

    // First check if user has multiple organisations
    const organisations = await userService.getUserOrganisations(authUserId);

    // If user has multiple organisations, check if one is selected
    if (organisations.length > 1) {
      const currentOrganisatieId = getCurrentOrganisatieId();

      if (currentOrganisatieId) {
        // Use selected organisation
        return await userService.getUserByAuthIdAndOrganisatie(authUserId, currentOrganisatieId);
      } else {
        // No organisation selected - this should have been handled in login/dashboard
        // But for safety, try getById (might fail, but that's expected)
        return await userService.getById(authUserId);
      }
    }

    // User has 0 or 1 organisation - use standard getById
    return await userService.getById(authUserId);
  } catch (error) {
    console.error('Error in getUserData:', error);
    throw error;
  }
}

export async function updateLastLogin(): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      console.warn('No user found to update last_login');
      return;
    }

    console.log('Updating last_login for user:', user.id);

    // Call the database function to update last_login
    const { error } = await supabase.rpc('update_user_last_login', {
      user_id: user.id,
    });

    if (error) {
      console.error('Error updating last_login:', error);
    } else {
      console.log('Successfully updated last_login');
    }
  } catch (error) {
    console.error('Exception updating last_login:', error);
  }
}

/**
 * Check if the current user has the required role
 * Returns the user data if they have the role, null otherwise
 */
export async function checkUserRole(requiredRole: string): Promise<any | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      console.warn('No authenticated user found');
      return null;
    }

    const dbUser = await getUserData(user.id);

    if (!dbUser) {
      console.warn('User not found in database');
      return null;
    }

    if (!hasRole(dbUser.role, requiredRole)) {
      console.warn(`User role '${dbUser.role}' does not match required role '${requiredRole}'`);
      return null;
    }

    return dbUser;
  } catch (error) {
    console.error('Error checking user role:', error);
    return null;
  }
}

/**
 * Redirect user to appropriate dashboard based on their role
 */
export async function redirectToRoleDashboard(router: any): Promise<void> {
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

    // Use selected role (from sessionStorage) or primary role (fallback) for routing
    const selectedRole = getCurrentRole();
    const roles = Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];
    const roleToUse =
      selectedRole && roles.includes(selectedRole as (typeof roles)[number])
        ? selectedRole
        : getPrimaryRole(dbUser.role);

    switch (roleToUse) {
      case 'admin':
        router.push('/dashboard/admin');
        break;
      case 'organisator':
        router.push('/dashboard/organisator');
        break;
      case 'guide':
        router.push('/dashboard/guide');
        break;
      case 'pilgrim':
        router.push('/dashboard/pilgrim');
        break;
      default:
        router.push('/login');
    }
  } catch (error) {
    console.error('Error redirecting to role dashboard:', error);
    router.push('/login');
  }
}

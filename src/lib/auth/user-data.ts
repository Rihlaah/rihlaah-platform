import { isAppOrganizerOnly } from '@/lib/helpers/role-utils';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

import type { UserOrganization, UserWithOrganization } from '@/lib/types';

async function importUserService() {
  const { userService } = await import('@/lib/database');
  return userService;
}

async function fetchUserForOrganization(
  authUserId: string,
  organizationId: string,
): Promise<UserWithOrganization | null> {
  const userService = await importUserService();
  return userService.getUserByAuthIdAndOrganization(authUserId, organizationId);
}

async function fetchUserDefault(authUserId: string): Promise<UserWithOrganization | null> {
  const userService = await importUserService();
  return userService.getById(authUserId);
}

/**
 * The row to use when no company was chosen. A row that only exists for the app
 * organizer role (card #817) is never taken while another company is offered.
 */
export async function fetchDefaultWebUser(
  authUserId: string,
  organizations: UserOrganization[],
): Promise<UserWithOrganization | null> {
  const user = await fetchUserDefault(authUserId);
  if (user && organizations.length > 0 && isAppOrganizerOnly(user.role)) {
    return fetchUserForOrganization(authUserId, organizations[0].organization_id);
  }
  return user;
}

export async function getUserData(authUserId: string): Promise<UserWithOrganization | null> {
  const userService = await importUserService();
  const organizations = await userService.getUserOrganizations(authUserId);

  if (organizations.length > 1) {
    const currentOrganizationId = getCurrentOrganizationId();
    if (currentOrganizationId) {
      return fetchUserForOrganization(authUserId, currentOrganizationId);
    }
  }

  return fetchDefaultWebUser(authUserId, organizations);
}

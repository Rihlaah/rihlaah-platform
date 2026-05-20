import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

import type { UserWithOrganization } from '@/lib/types';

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

export async function getUserData(authUserId: string): Promise<UserWithOrganization | null> {
  try {
    const userService = await importUserService();
    const organizations = await userService.getUserOrganizations(authUserId);

    if (organizations.length > 1) {
      const currentOrganizationId = getCurrentOrganizationId();
      if (currentOrganizationId) {
        return fetchUserForOrganization(authUserId, currentOrganizationId);
      }
    }

    return fetchUserDefault(authUserId);
  } catch (error: unknown) {
    console.error('Error in getUserData:', error);
    throw error;
  }
}

import { getCurrentOrganisatieId } from '@/lib/storage/organisation-storage';

import type { UserWithOrganisatie } from '@/lib/types';

async function importUserService() {
  const { userService } = await import('@/lib/database');
  return userService;
}

async function fetchUserForOrganisation(
  authUserId: string,
  organisatieId: string,
): Promise<UserWithOrganisatie | null> {
  const userService = await importUserService();
  return userService.getUserByAuthIdAndOrganisatie(authUserId, organisatieId);
}

async function fetchUserDefault(authUserId: string): Promise<UserWithOrganisatie | null> {
  const userService = await importUserService();
  return userService.getById(authUserId);
}

export async function getUserData(authUserId: string): Promise<UserWithOrganisatie | null> {
  try {
    const userService = await importUserService();
    const organisations = await userService.getUserOrganisations(authUserId);

    if (organisations.length > 1) {
      const currentOrganisatieId = getCurrentOrganisatieId();
      if (currentOrganisatieId) {
        return fetchUserForOrganisation(authUserId, currentOrganisatieId);
      }
    }

    return fetchUserDefault(authUserId);
  } catch (error: unknown) {
    console.error('Error in getUserData:', error);
    throw error;
  }
}

import { assertTripOwnership, TripNotFoundOrForbidden } from './trip-auth-guard';

import type { AuthenticatedUser } from './trip-auth-guard';

/** Null for an unknown or foreign trip: a server action that throws here would answer 500. */
export async function findTripOrganizer(tripId: string): Promise<AuthenticatedUser | null> {
  try {
    return await assertTripOwnership(tripId);
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return null;
    }
    throw error;
  }
}

'use server';

import { fetchAppStatuses } from '@/lib/repositories/app-access-repository';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';

/** Null for an unknown or foreign trip: a server action that throws here would answer 500. */
async function findOwnTripOrganization(tripId: string): Promise<string | null> {
  try {
    return (await assertTripOwnership(tripId)).organizationId;
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return null;
    }
    throw error;
  }
}

/** Card #827: the app status of every pilgrim of a trip, for an organizer of its company. */
export async function getTripAppStatuses(tripId: string) {
  const organizationId = await findOwnTripOrganization(tripId);
  return organizationId ? fetchAppStatuses(organizationId, { tripId }) : [];
}

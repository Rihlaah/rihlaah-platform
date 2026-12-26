'use server';

import { fetchAppStatuses } from '@/lib/repositories/app-access-repository';
import { assertTripOwnership } from '@/lib/services/trip/trip-auth-guard';

/** Card #827: the app status of every pilgrim of a trip, for an organizer of its company. */
export async function getTripAppStatuses(tripId: string) {
  const { organizationId } = await assertTripOwnership(tripId);
  return organizationId ? fetchAppStatuses(organizationId, { tripId }) : [];
}

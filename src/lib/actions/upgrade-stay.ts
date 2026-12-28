'use server';

import { type UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';
import {
  fetchKeptPilgrims,
  type KeptPilgrimName,
} from '@/lib/services/room-assignment/room-assignment-service';
import { fetchUpgradeStay } from '@/lib/services/room-assignment/upgrade-stay-fetch-service';
import { assertAccommodationOwnership } from '@/lib/services/trip/trip-auth-guard';

/**
 * Card #803: what the side-by-side page of a stay reads on the server. Every action first checks
 * that the caller organizes the accommodation's trip.
 */

export async function getUpgradeStayAction(
  accommodationId: string,
  tripId: string,
): Promise<UpgradeStay | null> {
  await assertAccommodationOwnership(accommodationId, tripId);
  return fetchUpgradeStay(accommodationId, tripId);
}

export async function getKeptPilgrimsAction(
  accommodationId: string,
  tripId: string,
): Promise<KeptPilgrimName[]> {
  await assertAccommodationOwnership(accommodationId, tripId);
  return fetchKeptPilgrims(accommodationId, tripId);
}

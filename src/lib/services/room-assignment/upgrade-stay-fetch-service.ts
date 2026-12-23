import { fetchPilgrimStays, fetchTripHotels } from '@/lib/repositories/hotel-stay-repository';

import { findUpgradeStayId } from './hotel-stays';

import type { UpgradeStay } from './hotel-stays';

/**
 * The stay of this hotel with the hotel of every pilgrim, or null when nothing has to be filtered:
 * the stay has no upgrade hotel, or the backend returns no stays.
 */
export async function fetchUpgradeStay(
  accommodationId: string,
  tripId: string,
): Promise<UpgradeStay | null> {
  const stayId = findUpgradeStayId(await fetchTripHotels(tripId), accommodationId);
  if (!stayId) {
    return null;
  }
  const stays = await fetchPilgrimStays(tripId, stayId);
  return stays.length > 0 ? { stayId, stays } : null;
}

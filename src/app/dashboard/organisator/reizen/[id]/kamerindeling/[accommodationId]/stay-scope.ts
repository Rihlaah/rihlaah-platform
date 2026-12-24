import { roomAvailabilityService } from '@/lib/database';
import { listUnplacedPilgrims, type UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';
import { findSideBySideHotels } from '@/lib/services/room-assignment/stay-board';

import type { Pilgrim } from '@/lib/types';

/**
 * Card #803: what "Niet geplaatst" of a hotel needs when its stay has an upgrade hotel: who booked
 * where, and who already has a room in another hotel of the stay.
 */

export interface StayScope {
  accommodationId: string;
  upgradeStay: UpgradeStay | null;
  placedElsewhere: ReadonlySet<string>;
}

interface HotelRow {
  id: string;
  upgrade_of_id?: string | null;
}

async function fetchPlacedIds(accommodationIds: string[]): Promise<Set<string>> {
  const rooms = await Promise.all(
    accommodationIds.map((id) => roomAvailabilityService.getByAccommodationId(id)),
  );
  return new Set(
    rooms.flat().flatMap((room) => (room.assignments ?? []).map((entry) => entry.pilgrim_id)),
  );
}

/** Null for a stay with one hotel: nothing to filter and nothing extra to read. */
export async function loadStayScope(
  hotels: HotelRow[],
  accommodationId: string,
  tripId: string,
): Promise<StayScope | null> {
  const stayHotels = findSideBySideHotels(hotels, accommodationId);
  if (!stayHotels) {
    return null;
  }
  const otherIds = stayHotels.map((hotel) => hotel.id).filter((id) => id !== accommodationId);
  const { getUpgradeStayAction } = await import('@/lib/actions/upgrade-stay');
  const [upgradeStay, placedElsewhere] = await Promise.all([
    getUpgradeStayAction(accommodationId, tripId),
    fetchPlacedIds(otherIds),
  ]);
  return { accommodationId, upgradeStay, placedElsewhere };
}

/** The pilgrims without a room; with a scope only those who booked this hotel. */
export function unplacedPilgrims(
  pilgrims: Pilgrim[],
  placedHere: ReadonlySet<string>,
  scope: StayScope | null,
): Pilgrim[] {
  if (!scope) {
    return pilgrims.filter((pilgrim) => !placedHere.has(pilgrim.id));
  }
  const { upgradeStay, accommodationId, placedElsewhere } = scope;
  const placedPilgrimIds = [...placedHere, ...placedElsewhere];
  return listUnplacedPilgrims({ pilgrims, upgradeStay, accommodationId, placedPilgrimIds });
}

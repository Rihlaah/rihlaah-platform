/**
 * Card #803: the rules of the page that shows both hotels of a stay side by side (design B3).
 * Pure logic, used in the browser; the database enforces the same rules on every write.
 */

import { standardHotels, upgradeHotelsOf } from '@/lib/utils/upgrade-hotels';

import { bookedHotelResolver } from './hotel-stays';

import type { UpgradeStay } from './hotel-stays';

export interface StayHotel {
  id: string;
  name: string;
  city: string;
  isUpgrade: boolean;
}

interface HotelRow {
  id: string;
  hotel_name?: string | null;
  city?: string | null;
  upgrade_of_id?: string | null;
}

/** The hotels of the stay of this hotel, the standard one first; null for an unknown hotel. */
export function findStayHotels(hotels: HotelRow[], accommodationId: string): StayHotel[] | null {
  const hotel = hotels.find((candidate) => candidate.id === accommodationId);
  const standardId = hotel?.upgrade_of_id ?? accommodationId;
  const standard = standardHotels(hotels).find((candidate) => candidate.id === standardId);
  const upgrades = upgradeHotelsOf(hotels, standardId);
  if (!standard) {
    return null;
  }
  return [standard, ...upgrades].map((row) => ({
    id: row.id,
    name: row.hotel_name ?? '',
    city: standard.city ?? '',
    isUpgrade: row.id !== standardId,
  }));
}

/** The hotels of the stay of this hotel, or null when the stay has only one. */
export function findSideBySideHotels(
  hotels: HotelRow[],
  accommodationId: string,
): StayHotel[] | null {
  const stayHotels = findStayHotels(hotels, accommodationId);
  return stayHotels && stayHotels.length > 1 ? stayHotels : null;
}

/** The room a pilgrim is in now, anywhere in the stay. */
export interface Placement {
  hotelId: string;
  roomId: string;
}

export type DropPlan =
  { kind: 'none' } | { kind: 'assign'; confirmed: boolean } | { kind: 'confirm' };

interface DropInput {
  upgradeStay: UpgradeStay | null;
  pilgrimId: string;
  /** The hotel and room the pilgrim is dropped on. */
  hotelId: string;
  roomId: string;
  placement: Placement | null;
}

/** Already deliberately in this hotel: changing rooms there needs no new question. */
function isConfirmedThere({ upgradeStay, pilgrimId, hotelId, placement }: DropInput): boolean {
  if (placement?.hotelId !== hotelId) {
    return false;
  }
  return Boolean(
    upgradeStay?.stays.some((stay) => stay.pilgrimId === pilgrimId && stay.otherHotelConfirmed),
  );
}

export function planDrop(input: DropInput): DropPlan {
  const { upgradeStay, pilgrimId, hotelId, roomId, placement } = input;
  if (placement?.roomId === roomId) {
    return { kind: 'none' };
  }
  if (!upgradeStay || bookedHotelResolver(upgradeStay)(pilgrimId) === hotelId) {
    return { kind: 'assign', confirmed: false };
  }
  return isConfirmedThere(input) ? { kind: 'assign', confirmed: true } : { kind: 'confirm' };
}

interface CandidateInput<Pilgrim> {
  pilgrims: Pilgrim[];
  upgradeStay: UpgradeStay | null;
  hotelId: string;
  placedHereIds: ReadonlySet<string>;
}

/** Who "Pelgrim uit ander hotel" offers: booked in another hotel and not in a room here. */
export function otherHotelCandidates<Pilgrim extends { id: string }>({
  pilgrims,
  upgradeStay,
  hotelId,
  placedHereIds,
}: CandidateInput<Pilgrim>): Pilgrim[] {
  if (!upgradeStay) {
    return [];
  }
  const bookedHotel = bookedHotelResolver(upgradeStay);
  return pilgrims.filter(
    (pilgrim) => bookedHotel(pilgrim.id) !== hotelId && !placedHereIds.has(pilgrim.id),
  );
}

/** The booked room type when the hotel has rooms but none of that type. */
export function missingRoomType(
  bookedType: string | null | undefined,
  hotelRoomTypes: string[],
): string | null {
  if (!bookedType || hotelRoomTypes.length === 0 || hotelRoomTypes.includes(bookedType)) {
    return null;
  }
  return bookedType;
}

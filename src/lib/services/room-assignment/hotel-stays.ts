/**
 * Card #803: which pilgrims belong to which hotel when a stay has an upgrade hotel. Pure logic on
 * the rows of the backend function `trip_pilgrim_stays`; the matcher itself knows nothing of hotels.
 */

import type { UnassignedReason } from './types';

export interface TripHotel {
  id: string;
  /** The standard hotel this hotel upgrades; null for a standard hotel. */
  upgradeOfId: string | null;
}

export interface PilgrimStay {
  pilgrimId: string;
  /** The standard hotel that identifies the stay. */
  stayAccommodationId: string;
  bookedAccommodationId: string;
  /** The hotel where the pilgrim has a room in this stay, otherwise the booked hotel. */
  actualAccommodationId: string;
  hasBed: boolean;
  /** True when the pilgrim was placed in another hotel than booked on purpose. */
  otherHotelConfirmed: boolean;
}

/** A stay with an upgrade hotel. A stay without one is passed as null: nothing to filter. */
export interface UpgradeStay {
  stayId: string;
  stays: PilgrimStay[];
}

interface HotelRunInput<Pilgrim> {
  pilgrims: Pilgrim[];
  upgradeStay: UpgradeStay | null;
  accommodationId: string;
}

/** The standard hotel of the accommodation's stay when that stay has an upgrade hotel. */
export function findUpgradeStayId(hotels: TripHotel[], accommodationId: string): string | null {
  const stayId = hotels.find((hotel) => hotel.id === accommodationId)?.upgradeOfId;
  const standardId = stayId ?? accommodationId;
  return hotels.some((hotel) => hotel.upgradeOfId === standardId) ? standardId : null;
}

/** Without a row a pilgrim booked the standard hotel. */
export function bookedHotelResolver(upgradeStay: UpgradeStay): (pilgrimId: string) => string {
  const booked = new Map(
    upgradeStay.stays.map((stay) => [stay.pilgrimId, stay.bookedAccommodationId]),
  );
  return (pilgrimId) => booked.get(pilgrimId) ?? upgradeStay.stayId;
}

export function isDeliberatelyElsewhere(stay: PilgrimStay): boolean {
  return stay.otherHotelConfirmed && stay.actualAccommodationId !== stay.bookedAccommodationId;
}

/** The pilgrims of the stay that were deliberately placed in another hotel than booked. */
export function deviatingStays(upgradeStay: UpgradeStay | null): PilgrimStay[] {
  return upgradeStay ? upgradeStay.stays.filter(isDeliberatelyElsewhere) : [];
}

/** The deliberately placed pilgrims whose room is in this hotel: a new run keeps them. */
export function keptPilgrimIds(upgradeStay: UpgradeStay | null, accommodationId: string): string[] {
  return deviatingStays(upgradeStay)
    .filter((stay) => stay.actualAccommodationId === accommodationId)
    .map((stay) => stay.pilgrimId);
}

/**
 * The pilgrims of the stay who belong in another hotel than this one: they have a room there,
 * confirmed or not, or booked it and have no room yet.
 */
export function pilgrimIdsInOtherHotel(
  upgradeStay: UpgradeStay | null,
  accommodationId: string,
): string[] {
  const stays = upgradeStay?.stays ?? [];
  return stays
    .filter((stay) => stay.actualAccommodationId !== accommodationId)
    .map((stay) => stay.pilgrimId);
}

/** The pilgrims a run of this hotel has to place. */
export function planHotelRun<Pilgrim extends { id: string }>({
  pilgrims,
  upgradeStay,
  accommodationId,
}: HotelRunInput<Pilgrim>): { pool: Pilgrim[] } {
  if (!upgradeStay) {
    return { pool: pilgrims };
  }
  const bookedHotel = bookedHotelResolver(upgradeStay);
  const elsewhere = new Set(deviatingStays(upgradeStay).map((stay) => stay.pilgrimId));
  const pool = pilgrims.filter(
    (pilgrim) => bookedHotel(pilgrim.id) === accommodationId && !elsewhere.has(pilgrim.id),
  );
  return { pool };
}

/**
 * In a stay with two hotels "no room of this type left" is not enough: say that this hotel does
 * not have the type at all.
 */
export function explainMissingRoomTypes(
  reasons: UnassignedReason[],
  hotelRoomTypes: string[],
): UnassignedReason[] {
  const types = new Set(hotelRoomTypes);
  return reasons.map((reason) =>
    reason.reason_code === 'NO_ROOM_OF_TYPE' && !types.has(reason.room_type)
      ? { ...reason, reason_code: 'ROOM_TYPE_NOT_IN_HOTEL' }
      : reason,
  );
}

interface UnplacedInput<Pilgrim> extends HotelRunInput<Pilgrim> {
  /** Pilgrims with a room in any hotel of the stay. */
  placedPilgrimIds: string[];
}

/** "Niet geplaatst" of a hotel: booked here and without a room in any hotel of the stay. */
export function listUnplacedPilgrims<Pilgrim extends { id: string }>({
  pilgrims,
  upgradeStay,
  accommodationId,
  placedPilgrimIds,
}: UnplacedInput<Pilgrim>): Pilgrim[] {
  const placed = new Set(placedPilgrimIds);
  const bookedHotel = upgradeStay ? bookedHotelResolver(upgradeStay) : () => accommodationId;
  return pilgrims.filter(
    (pilgrim) => bookedHotel(pilgrim.id) === accommodationId && !placed.has(pilgrim.id),
  );
}

export interface KeptPilgrim<Pilgrim> {
  pilgrim: Pilgrim;
  bookedAccommodationId: string;
  actualAccommodationId: string;
}

/** The pilgrims a new run of the stay leaves where they are, to name them beforehand. */
export function listKeptPilgrims<Pilgrim extends { id: string }>(
  pilgrims: Pilgrim[],
  upgradeStay: UpgradeStay | null,
): KeptPilgrim<Pilgrim>[] {
  const pilgrimsById = new Map(pilgrims.map((pilgrim) => [pilgrim.id, pilgrim]));
  return deviatingStays(upgradeStay).flatMap((stay) => {
    const pilgrim = pilgrimsById.get(stay.pilgrimId);
    const { bookedAccommodationId, actualAccommodationId } = stay;
    return pilgrim ? [{ pilgrim, bookedAccommodationId, actualAccommodationId }] : [];
  });
}

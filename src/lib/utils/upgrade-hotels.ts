/**
 * Card #801: a stay has one standard hotel and optionally an upgrade hotel, which points to it
 * with `upgrade_of_id`. Cities are counted by standard hotels only.
 */

import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';

export interface StayHotelRow {
  id: string;
  hotel_name?: string | null;
  upgrade_of_id?: string | null;
}

/** Separates the hotels of one stay in a transport route text. */
const STAY_HOTEL_SEPARATOR = ' / ';

export function standardHotels<T extends { upgrade_of_id?: string | null }>(stays: T[]): T[] {
  return stays.filter((stay) => !stay.upgrade_of_id);
}

export function upgradeHotelsOf<T extends { upgrade_of_id?: string | null }>(
  stays: T[],
  standardId: string,
): T[] {
  return stays.filter((stay) => stay.upgrade_of_id === standardId);
}

export function stayHotelLabel(standardName: string, upgradeNames: string[]): string {
  return [standardName, ...upgradeNames].filter(Boolean).join(STAY_HOTEL_SEPARATOR);
}

/** "VOCO / The Address" for the stay of the given standard hotel. */
export function stayLabelOf(stays: StayHotelRow[], standardId: string): string {
  const standard = stays.find((stay) => stay.id === standardId);
  const upgradeNames = upgradeHotelsOf(stays, standardId).map((stay) => stay.hotel_name ?? '');
  return stayHotelLabel(standard?.hotel_name ?? '', upgradeNames);
}

export interface BookableRoomType {
  room_type: string;
  is_bookable?: boolean | null;
}

function bookableTypes(rows: BookableRoomType[]): Set<string> {
  return new Set(rows.filter((row) => row.is_bookable).map((row) => row.room_type));
}

/** Bookable room types of the standard hotel that the upgrade hotel cannot offer. */
export function missingUpgradeRoomTypes(
  standard: BookableRoomType[],
  upgrade: BookableRoomType[],
): string[] {
  const offered = bookableTypes(upgrade);
  return [...bookableTypes(standard)].filter((roomType) => !offered.has(roomType)).sort();
}

interface NewStay {
  city?: string;
  hotel_name?: string;
  upgrade_hotel_name?: string;
}

/** How a new transport route names a stay: "VOCO / The Address", else the city. */
export function stayRouteName(stay: NewStay | undefined, fallback: string): string {
  const hotels = stayHotelLabel(stay?.hotel_name ?? '', [stay?.upgrade_hotel_name ?? '']);
  return hotels || stay?.city || fallback;
}

interface UpgradeLink {
  category?: string | null;
  trip_accommodation_id?: string | null;
  is_active?: boolean | null;
}

/**
 * Card #802: the stays the booking page shows, one per standard hotel. A stay names its upgrade
 * hotel only when an extra of the trip books it.
 */
export function timelineStays<T extends StayHotelRow>(
  accommodations: T[],
  extras: UpgradeLink[],
): Array<T & { upgrade_hotel_name?: string }> {
  const offered = new Set(
    extras
      .filter((extra) => isUpgradeExtra(extra) && extra.is_active !== false)
      .map((extra) => extra.trip_accommodation_id),
  );
  return standardHotels(accommodations).map((stay) => {
    const upgrade = upgradeHotelsOf(accommodations, stay.id).find((hotel) => offered.has(hotel.id));
    return upgrade?.hotel_name ? { ...stay, upgrade_hotel_name: upgrade.hotel_name } : stay;
  });
}

interface UpgradeExtraLink {
  category?: string | null;
  trip_accommodation_id?: string | null;
}

/**
 * Card #811: names the stay (its standard hotel) of every upgrade extra, so the booking page can
 * switch the first upgrade off when a second upgrade hotel of the same stay is selected.
 */
export function withUpgradeStays<T extends UpgradeExtraLink>(
  extras: T[],
  stays: StayHotelRow[],
): Array<T & { upgrade_stay_id?: string }> {
  return extras.map((extra) => {
    const hotel = isUpgradeExtra(extra)
      ? stays.find((stay) => stay.id === extra.trip_accommodation_id)
      : undefined;
    return hotel?.upgrade_of_id ? { ...extra, upgrade_stay_id: hotel.upgrade_of_id } : extra;
  });
}

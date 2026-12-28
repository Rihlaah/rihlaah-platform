/**
 * Card #804: a stay with an upgrade hotel splits a booking over two hotels, so its rooms fill per
 * hotel. Who sleeps where comes from the booking's own upgrade holdings, never from room
 * assignments. Pure; partial-room-alert-service.ts feeds it.
 */

import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import { standardHotels, upgradeHotelsOf } from '@/lib/utils/upgrade-hotels';

import { findPartialRooms, type PartialRoomFindings } from './partial-room-rule';

export interface AlertHotel {
  id: string;
  hotel_name: string | null;
  city: string | null;
  upgrade_of_id?: string | null;
}

export interface HotelCapacityRow {
  accommodation_id: string;
  room_type: string;
  places: number | null;
}

export interface StayOccupant {
  /** booking_pilgrim_id */
  id: string;
  name: string;
  /** Null or empty for a person without a bed. */
  roomType: string | null;
}

export interface UpgradeLine {
  extra_code?: string;
  name?: string;
  category?: string | null;
  trip_accommodation_id?: string | null;
  quantity?: number;
}

export interface UpgradeHolding {
  booking_pilgrim_id: string;
  extra_code: string;
  quantity: number;
}

function upgradeLines(selection: unknown): UpgradeLine[] {
  const lines = Array.isArray(selection) ? (selection as UpgradeLine[]) : [];
  return lines.filter((line) => isUpgradeExtra(line) && line.trip_accommodation_id);
}

const codeOf = (line: UpgradeLine) => line.extra_code || line.name || '';

/** The upgrade hotel each booking person holds. */
export function upgradeHotelByPerson(
  selection: unknown,
  holdings: UpgradeHolding[],
): Map<string, string> {
  const hotelByCode = new Map(
    upgradeLines(selection).map((line) => [codeOf(line), line.trip_accommodation_id as string]),
  );
  return new Map(
    holdings.flatMap((holding) => {
      const hotelId = hotelByCode.get(holding.extra_code);
      return hotelId && holding.quantity > 0
        ? [[holding.booking_pilgrim_id, hotelId] as const]
        : [];
    }),
  );
}

export function hasUnassignedUpgrades(selection: unknown, holdings: UpgradeHolding[]): boolean {
  const booked = new Map<string, number>();
  for (const line of upgradeLines(selection)) {
    booked.set(codeOf(line), (booked.get(codeOf(line)) ?? 0) + (line.quantity ?? 0));
  }
  return [...booked].some(([code, quantity]) => {
    const assigned = holdings
      .filter((holding) => holding.extra_code === code)
      .reduce((total, holding) => total + holding.quantity, 0);
    return assigned < quantity;
  });
}

interface StayGapsInput {
  hotels: AlertHotel[];
  capacities: HotelCapacityRow[];
  occupants: StayOccupant[];
  upgradeHotelOf: ReadonlyMap<string, string>;
}

/** The hotel's own places per room type; the standard hotel's where it has none. */
function capacitiesOf(rows: HotelCapacityRow[], hotelId: string, standardId: string) {
  const byType = new Map<string, number[]>();
  const add = (row: HotelCapacityRow) =>
    byType.set(row.room_type, [...(byType.get(row.room_type) ?? []), row.places ?? 0]);
  const own = rows.filter((row) => row.accommodation_id === hotelId);
  own.forEach(add);
  const ownTypes = new Set(own.map((row) => row.room_type));
  rows
    .filter((row) => row.accommodation_id === standardId && !ownTypes.has(row.room_type))
    .forEach(add);
  return byType;
}

function occupantsByHotel(input: StayGapsInput, standard: AlertHotel) {
  const upgrades = upgradeHotelsOf(input.hotels, standard.id);
  const upgradeIds = new Set(upgrades.map((hotel) => hotel.id));
  return [standard, ...upgrades].map((hotel) => ({
    hotel,
    occupants: input.occupants.filter((occupant) => {
      const held = input.upgradeHotelOf.get(occupant.id);
      const sleepsIn = held && upgradeIds.has(held) ? held : standard.id;
      return sleepsIn === hotel.id;
    }),
  }));
}

/** The partially filled rooms of every hotel of the trip, each named by its hotel. */
export function findStayGaps(input: StayGapsInput): PartialRoomFindings {
  const findings: PartialRoomFindings = { gaps: [], unknownRoomTypes: [] };
  for (const standard of standardHotels(input.hotels)) {
    for (const { hotel, occupants } of occupantsByHotel(input, standard)) {
      const found = findPartialRooms(
        occupants,
        capacitiesOf(input.capacities, hotel.id, standard.id),
      );
      const named = { hotelName: hotel.hotel_name ?? '', city: hotel.city ?? '' };
      findings.gaps.push(...found.gaps.map((gap) => ({ ...gap, ...named })));
      findings.unknownRoomTypes.push(...found.unknownRoomTypes);
    }
  }
  return findings;
}

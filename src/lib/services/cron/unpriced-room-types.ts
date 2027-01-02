// Card #871: which room types of which trips get a "Kamertype mist prijs" alert. The booking page
// offers one entry per room type name across the standard hotels of a trip (groupRoomTypes), so a
// price in one of those hotels is enough.
import { isHajjTrip } from '@/lib/utils/trip-type';

export interface TripInfo {
  id: string;
  trip_name: string;
  organization_id: string;
  status: string;
  type?: string | null;
}

interface HotelOfRoom {
  trip_id: string;
  upgrade_of_id?: string | null;
}

export interface PricedRoomRecord {
  room_type: string;
  price_per_person: number | null;
  trip_accommodations: HotelOfRoom | null;
}

export interface UnpricedRoomRecord {
  room_type: string;
  count: number;
  price_per_person: number | null;
  trip_accommodations: (HotelOfRoom & { trips: TripInfo | null }) | null;
}

export interface RoomTypeAlert {
  trip: TripInfo;
  roomType: string;
  /** False while the bookings still have to decide the rooms (card #853). */
  hasRooms: boolean;
}

// Card #801: upgrade hotels are priced by their extra, not per room type.
// Card #766: Hajj trips have no prices at all.
function isAlertableRoom(room: UnpricedRoomRecord): boolean {
  const hotel = room.trip_accommodations;
  const trip = hotel?.trips;
  if (!trip || hotel.upgrade_of_id) {
    return false;
  }
  return !isHajjTrip(trip) && trip.status !== 'archived' && trip.status !== 'cancelled';
}

export function selectAlertableRooms(rooms: UnpricedRoomRecord[]): UnpricedRoomRecord[] {
  return rooms.filter(isAlertableRoom);
}

function tripRoomTypeKey(tripId: string, roomType: string): string {
  return JSON.stringify([tripId, roomType]);
}

function standardPricedKeys(pricedRooms: PricedRoomRecord[]): Set<string> {
  const keys = new Set<string>();
  for (const { room_type, price_per_person, trip_accommodations: hotel } of pricedRooms) {
    if (hotel && !hotel.upgrade_of_id && (price_per_person ?? 0) > 0) {
      keys.add(tripRoomTypeKey(hotel.trip_id, room_type));
    }
  }
  return keys;
}

export function roomTypesToAlert(
  unpricedRooms: UnpricedRoomRecord[],
  pricedRooms: PricedRoomRecord[],
): RoomTypeAlert[] {
  const priced = standardPricedKeys(pricedRooms);
  const alerts = new Map<string, RoomTypeAlert>();
  for (const room of selectAlertableRooms(unpricedRooms)) {
    const trip = room.trip_accommodations!.trips!;
    const key = tripRoomTypeKey(trip.id, room.room_type);
    if (!priced.has(key)) {
      const hasRooms = room.count > 0 || alerts.get(key)?.hasRooms === true;
      alerts.set(key, { trip, roomType: room.room_type, hasRooms });
    }
  }
  return [...alerts.values()];
}

import type {
  PilgrimForAssignment,
  RoomDefinition,
  RoomGenderType,
  RoomTypePlaces,
} from '@/lib/services/room-assignment/types';

/** Places as the backfill stores them for the classic N-persoons room types. */
export const LEGACY_ROOM_TYPE_PLACES: RoomTypePlaces = {
  '1-persoons': 1,
  '2-persoons': 2,
  '3-persoons': 3,
  '4-persoons': 4,
};

/** No stored places at all: the matcher falls back to the rooms it was handed. */
export const NO_ROOM_TYPE_PLACES: RoomTypePlaces = {};

let pilgrimCounter = 0;
let roomCounter = 0;

export function resetCounters(): void {
  pilgrimCounter = 0;
  roomCounter = 0;
}

export function makePilgrim(overrides: Partial<PilgrimForAssignment> = {}): PilgrimForAssignment {
  pilgrimCounter += 1;
  const index = pilgrimCounter;
  return {
    id: `pilgrim-${index}`,
    booking_number: `booking-${index}`,
    first_name: `First${index}`,
    last_name: `Last${index}`,
    gender: 'male',
    room_type_booked: '2-persoons',
    trip_id: 'trip-test',
    co_bookers_together: true,
    roommate_group: null,
    is_main_booker: false,
    ...overrides,
  };
}

export function makeRoom(overrides: Partial<RoomDefinition> = {}): RoomDefinition {
  roomCounter += 1;
  const index = roomCounter;
  const capacity = overrides.capacity ?? 2;
  return {
    id: `room-${index}`,
    room_number: String(index).padStart(3, '0'),
    room_type: `${capacity}-persoons`,
    capacity,
    gender_type: null as RoomGenderType | null,
    occupants: [],
    ...overrides,
  };
}

export function makeBooking(
  bookingNumber: string,
  members: Array<Partial<PilgrimForAssignment>>,
  shared: Partial<PilgrimForAssignment> = {},
): PilgrimForAssignment[] {
  return members.map((member) =>
    makePilgrim({ booking_number: bookingNumber, ...shared, ...member }),
  );
}

export function makeRooms(
  spec: Array<{ count: number; capacity: number; gender_type?: RoomGenderType | null }>,
): RoomDefinition[] {
  const rooms: RoomDefinition[] = [];
  for (const entry of spec) {
    for (let i = 0; i < entry.count; i += 1) {
      rooms.push(makeRoom({ capacity: entry.capacity, gender_type: entry.gender_type ?? null }));
    }
  }
  return rooms;
}

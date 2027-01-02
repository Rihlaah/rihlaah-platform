import { generateNewRoomRecords } from '@/lib/helpers/new-room-records';

import { hotelPopulation, planHotelAssignment } from './hotel-run-planner';

import type { HotelRunInputs, RoomRow } from './hotel-run-loader';
import type { RoomAddition } from '@/lib/helpers/new-room-records';

/**
 * Card #853: the rooms a hotel lacks when the bookings decide the rooms. Pure logic. The hotel is
 * planned with spare rooms beside its own; the spare rooms that were used are the ones it lacks. So
 * every rule of the matcher (roommates, men and women, "samenreizen") also decides the rooms.
 */

const SPARE_NUMBER_PADDING = 6;

/**
 * One spare room per person to place: each of them fills at most one empty room, so that is always
 * enough. A room type the hotel does not offer has no known places and gets none.
 */
function spareRooms(inputs: HotelRunInputs): RoomRow[] {
  const neededTypes = hotelPopulation(inputs)
    .pool.map((pilgrim) => pilgrim.room_type_booked)
    .filter((roomType) => Object.hasOwn(inputs.roomTypePlaces, roomType));
  return neededTypes.map((roomType, index) => ({
    id: `spare-${index}`,
    room_number: String(index).padStart(SPARE_NUMBER_PADDING, '0'),
    room_type: roomType,
    gender_type: null,
    accommodation_id: inputs.accommodationId,
    is_spare: true,
  }));
}

function withRooms(inputs: HotelRunInputs, rooms: RoomRow[]): HotelRunInputs {
  return { ...inputs, roomRows: [...inputs.roomRows, ...rooms] };
}

function countByType(rooms: RoomRow[]): RoomAddition[] {
  const counts = new Map<string, number>();
  rooms.forEach(({ room_type }) => counts.set(room_type, (counts.get(room_type) ?? 0) + 1));
  return [...counts]
    .map(([room_type, count]) => ({ room_type, count }))
    .sort((left, right) => left.room_type.localeCompare(right.room_type));
}

function usedSpareRooms(inputs: HotelRunInputs): RoomAddition[] {
  const spares = spareRooms(inputs);
  const { assignments } = planHotelAssignment(withRooms(inputs, spares));
  const usedIds = new Set(assignments.map((assignment) => assignment.room_availability_id));
  return countByType(spares.filter((room) => usedIds.has(room.id)));
}

function newRooms({ accommodationId, roomRows }: HotelRunInputs, additions: RoomAddition[]) {
  return generateNewRoomRecords(accommodationId, additions, roomRows).map(
    ({ accommodation_id, room_number, room_type }): RoomRow => ({
      id: crypto.randomUUID(),
      accommodation_id,
      room_number,
      room_type,
      gender_type: null,
    }),
  );
}

/** Every round that adds rooms starts with too few of them, and adds at most one per person. */
const MAX_ROOMS_PER_PERSON = 2;

/**
 * Repeats until no spare room is used any more: the room number decides between two equally good
 * rooms, so the real numbers can lead to another choice. The next run starts with that same last
 * question, and therefore adds nothing. It ends, because once there is an empty room for everybody
 * no spare room is used; the limit turns a mistake in that reasoning into an error.
 */
export function findNeededRooms(inputs: HotelRunInputs): RoomRow[] {
  const limit = spareRooms(inputs).length * MAX_ROOMS_PER_PERSON;
  const added: RoomRow[] = [];
  let additions = usedSpareRooms(inputs);
  while (additions.length > 0) {
    added.push(...newRooms(withRooms(inputs, added), additions));
    if (added.length > limit) {
      throw new Error('Needed Rooms Error: more rooms than the bookings can use');
    }
    additions = usedSpareRooms(withRooms(inputs, added));
  }
  return added;
}

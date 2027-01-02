/** The rows of rooms that are added to a hotel: by hand and by an automatic run (card #853). */

const ROOM_NUMBER_PADDING = 3;
const ROOM_NUMBER_RADIX = 10;

export interface NewRoomRecord {
  accommodation_id: string;
  room_number: string;
  room_type: string;
  is_available: boolean;
}

export interface RoomAddition {
  room_type: string;
  count: number;
}

interface NumberedRoom {
  room_number: string;
}

function findNextAvailableRoomNumber(usedRoomNumbers: Set<number>, startFrom: number): number {
  let candidate = startFrom;

  while (usedRoomNumbers.has(candidate)) {
    candidate++;
  }

  return candidate;
}

function buildUsedRoomNumberSet(existingRooms: NumberedRoom[]): Set<number> {
  const usedNumbers = new Set<number>();

  for (const room of existingRooms) {
    const parsed = parseInt(room.room_number, ROOM_NUMBER_RADIX);
    if (!isNaN(parsed)) {
      usedNumbers.add(parsed);
    }
  }

  return usedNumbers;
}

/** Numbers the new rooms 001, 002, … and skips every number the hotel already uses. */
export function generateNewRoomRecords(
  accommodationId: string,
  additions: RoomAddition[],
  existingRooms: NumberedRoom[],
): NewRoomRecord[] {
  const usedRoomNumbers = buildUsedRoomNumberSet(existingRooms);
  const newRooms: NewRoomRecord[] = [];
  let currentRoomNumber = 1;

  for (const addition of additions) {
    for (let roomIndex = 0; roomIndex < addition.count; roomIndex++) {
      currentRoomNumber = findNextAvailableRoomNumber(usedRoomNumbers, currentRoomNumber);

      newRooms.push({
        accommodation_id: accommodationId,
        room_number: currentRoomNumber.toString().padStart(ROOM_NUMBER_PADDING, '0'),
        room_type: addition.room_type,
        is_available: true,
      });

      usedRoomNumbers.add(currentRoomNumber);
      currentRoomNumber++;
    }
  }

  return newRooms;
}

import { describe, expect, it } from 'vitest';

import {
  buildPartialRoomMessage,
  buildPartialRoomTitle,
  findPartialRooms,
  formatPartialRoomDeadline,
  parseRoomTypeFromTitle,
  type PartialRoomOccupant,
  type RoomCapacitiesByType,
} from '@/lib/services/booking/partial-room-rule';

const THREE = 3;
const FOUR = 4;

const STANDARD_CAPACITIES: RoomCapacitiesByType = new Map([
  ['1-persoons', [1, 1]],
  ['2-persoons', [2, 2]],
  ['3-persoons', [THREE, THREE]],
  ['4-persoons', [FOUR, FOUR]],
]);

function occupants(roomType: string | null, ...names: string[]): PartialRoomOccupant[] {
  return names.map((name) => ({ roomType, name }));
}

describe('findPartialRooms', () => {
  it('flags one person in a 3-person room (scenario 1)', () => {
    const result = findPartialRooms(occupants('3-persoons', 'Mohammed Test'), STANDARD_CAPACITIES);
    expect(result.gaps).toEqual([
      { roomType: '3-persoons', remainder: 1, places: THREE, names: ['Mohammed Test'] },
    ]);
  });

  it('flags one person in a 2-person room (scenario 2)', () => {
    const result = findPartialRooms(occupants('2-persoons', 'Badr Test'), STANDARD_CAPACITIES);
    expect(result.gaps).toMatchObject([{ roomType: '2-persoons', remainder: 1, places: 2 }]);
  });

  it('does not flag a full 2-person room (scenario 3)', () => {
    const result = findPartialRooms(occupants('2-persoons', 'A', 'B'), STANDARD_CAPACITIES);
    expect(result.gaps).toEqual([]);
  });

  it('reports only the remainder for 4 persons in 3-person rooms (scenario 4)', () => {
    const result = findPartialRooms(
      occupants('3-persoons', 'A', 'B', 'C', 'D'),
      STANDARD_CAPACITIES,
    );
    expect(result.gaps).toEqual([
      { roomType: '3-persoons', remainder: 1, places: THREE, names: ['D'] },
    ]);
  });

  it('does not flag mixed room types that are all full (scenario 5)', () => {
    const people = [...occupants('2-persoons', 'A', 'B'), ...occupants('1-persoons', 'C')];
    expect(findPartialRooms(people, STANDARD_CAPACITIES).gaps).toEqual([]);
  });

  it('returns one gap per room type with a gap (scenario 6)', () => {
    const people = [...occupants('2-persoons', 'A'), ...occupants('3-persoons', 'B')];
    const roomTypes = findPartialRooms(people, STANDARD_CAPACITIES).gaps.map((gap) => gap.roomType);
    expect(roomTypes).toEqual(['2-persoons', '3-persoons']);
  });

  it('flags a couple in a 3-person room with 2 of 3 (scenario 7)', () => {
    const result = findPartialRooms(occupants('3-persoons', 'A', 'B'), STANDARD_CAPACITIES);
    expect(result.gaps).toMatchObject([{ remainder: 2, places: THREE, names: ['A', 'B'] }]);
  });

  it('ignores persons without a room type, such as babies (scenario 8)', () => {
    const people = [...occupants('2-persoons', 'A', 'B'), ...occupants(null, 'Baby')];
    const result = findPartialRooms(people, STANDARD_CAPACITIES);
    expect(result).toEqual({ gaps: [], unknownRoomTypes: [] });
  });

  it('reports an unknown room type and raises no gap (scenario 9)', () => {
    const result = findPartialRooms(occupants('3-persoons', 'A'), new Map());
    expect(result).toEqual({ gaps: [], unknownRoomTypes: ['3-persoons'] });
  });

  it('returns a single gap when accommodations differ in capacity (scenario 10)', () => {
    const capacities: RoomCapacitiesByType = new Map([['3-persoons', [THREE, FOUR]]]);
    const result = findPartialRooms(occupants('3-persoons', 'A', 'B', 'C'), capacities);
    expect(result.gaps).toEqual([
      { roomType: '3-persoons', remainder: THREE, places: FOUR, names: ['A', 'B', 'C'] },
    ]);
  });

  it('never flags a capacity of 1', () => {
    expect(findPartialRooms(occupants('1-persoons', 'A'), STANDARD_CAPACITIES).gaps).toEqual([]);
  });
});

describe('title helpers', () => {
  it('builds a stable title without names or counts', () => {
    expect(buildPartialRoomTitle('3-persoons')).toBe('Niet volledig gevulde 3-persoonskamer');
  });

  it('parses the room type back from the title', () => {
    expect(parseRoomTypeFromTitle('Niet volledig gevulde 2-persoonskamer')).toBe('2-persoons');
    expect(parseRoomTypeFromTitle('Speciale zorg: Rolstoel')).toBeNull();
  });
});

describe('formatPartialRoomDeadline', () => {
  it('subtracts 7 days: 11-12-2026 gives 04-12-2026', () => {
    expect(formatPartialRoomDeadline('2026-12-11')).toBe('04-12-2026');
  });

  it('crosses month and year boundaries', () => {
    expect(formatPartialRoomDeadline('2027-01-03')).toBe('27-12-2026');
  });

  it('accepts a timestamp and rejects garbage', () => {
    expect(formatPartialRoomDeadline('2026-12-11T00:00:00+00:00')).toBe('04-12-2026');
    expect(formatPartialRoomDeadline('nope')).toBeNull();
  });
});

describe('buildPartialRoomMessage', () => {
  const bookedPlaces = (remainder: number) =>
    buildPartialRoomMessage({
      bookingNumber: 'BK-1',
      gap: { roomType: '3-persoons', remainder, places: THREE, names: ['Mohammed Test'] },
      mainBookerName: 'Mohammed Test',
      deadline: null,
    });

  it('says "is geboekt" for exactly one place', () => {
    expect(bookedPlaces(1)).toContain('1 van de 3 plekken is geboekt');
  });

  it('says "zijn geboekt" for more than one place', () => {
    expect(bookedPlaces(2)).toContain('2 van de 3 plekken zijn geboekt');
  });

  it('fills the card template', () => {
    const message = buildPartialRoomMessage({
      bookingNumber: 'BK-1',
      gap: { roomType: '3-persoons', remainder: 1, places: THREE, names: ['Mohammed Test'] },
      mainBookerName: 'Mohammed Test',
      deadline: '04-12-2026',
    });
    expect(message).toBe(
      'Boeking BK-1 bevat een 3-persoonskamer die niet volledig gevuld is: 1 van de 3 plekken is geboekt (Mohammed Test). ' +
        'Neem contact op met hoofdboeker Mohammed Test over een mogelijke kameraanpassing. ' +
        'Pas de boeking aan, annuleer, of deel de pelgrim(s) handmatig in bij een andere boeking. Uiterste datum: 04-12-2026.',
    );
  });

  it('omits the deadline sentence when there is no start date', () => {
    const message = buildPartialRoomMessage({
      bookingNumber: 'BK-1',
      gap: { roomType: '2-persoons', remainder: 1, places: 2, names: ['A'] },
      mainBookerName: 'A',
      deadline: null,
    });
    expect(message).not.toContain('Uiterste datum');
  });
});

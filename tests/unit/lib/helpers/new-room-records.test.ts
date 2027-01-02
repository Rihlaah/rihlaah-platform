import { describe, expect, it } from 'vitest';

import { generateNewRoomRecords } from '@/lib/helpers/new-room-records';

const numbersOf = (additions: { room_type: string; count: number }[], existing: string[] = []) =>
  generateNewRoomRecords(
    'hotel',
    additions,
    existing.map((room_number) => ({ room_number })),
  ).map((room) => `${room.room_number} ${room.room_type}`);

describe('generateNewRoomRecords', () => {
  it('numbers the rooms in the order of the types', () => {
    expect(
      numbersOf([
        { room_type: 'A', count: 2 },
        { room_type: 'B', count: 1 },
      ]),
    ).toEqual(['001 A', '002 A', '003 B']);
  });

  it('skips the numbers in use and ignores room names', () => {
    expect(numbersOf([{ room_type: 'A', count: 3 }], ['001', '3', 'Suite'])).toEqual([
      '002 A',
      '004 A',
      '005 A',
    ]);
  });

  it('makes rooms of this hotel that are available', () => {
    expect(generateNewRoomRecords('hotel', [{ room_type: 'A', count: 1 }], [])).toEqual([
      { accommodation_id: 'hotel', room_number: '001', room_type: 'A', is_available: true },
    ]);
  });
});

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

const { countRoomTypes } =
  await import('@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/stay/room-edits');

/** Card #853: the row of a room type also holds its price, so it stays without rooms. */
describe('countRoomTypes after a room was deleted', () => {
  const ROOMS = [{ room_type: '2-persoons' }, { room_type: '2-persoons' }];
  const STORED = [
    { room_type: '2-persoons', count: 2, remarks: 'Bij de lift' },
    { room_type: '3-persoons', count: 1 },
    { room_type: '4-persoons', count: 0 },
  ];
  const DOUBLE = { room_type: '2-persoons', count: 2, remarks: 'Bij de lift' };
  const TRIPLE = { room_type: '3-persoons', count: 0, remarks: '' };
  const QUAD = { room_type: '4-persoons', count: 0, remarks: '' };

  it('keeps every type when the bookings decide the rooms', () => {
    expect(countRoomTypes(ROOMS, STORED, 'from_bookings')).toEqual([DOUBLE, TRIPLE, QUAD]);
  });

  it('drops the type that lost its last room when the numbers are fixed', () => {
    expect(countRoomTypes(ROOMS, STORED, 'fixed')).toEqual([QUAD, DOUBLE]);
  });
});

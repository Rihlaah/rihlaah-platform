import { describe, expect, it } from 'vitest';

import { keepsEmptyRoomType } from '@/lib/helpers/empty-room-types';
import { bookingsDecideRooms, isRoomCountMode } from '@/lib/utils/room-count-mode';

describe('the room count mode of a trip', () => {
  it('knows the two modes only', () => {
    expect(['from_bookings', 'fixed'].every(isRoomCountMode)).toBe(true);
    expect([null, undefined, '', 'bookings', 1].some(isRoomCountMode)).toBe(false);
  });

  it('works with fixed numbers unless the trip says otherwise', () => {
    expect(bookingsDecideRooms('from_bookings')).toBe(true);
    expect([null, undefined, 'fixed' as const].some(bookingsDecideRooms)).toBe(false);
  });
});

describe('keepsEmptyRoomType', () => {
  it('keeps every type when the bookings decide', () => {
    expect(keepsEmptyRoomType('from_bookings', { count: 2 })).toBe(true);
    expect(keepsEmptyRoomType('from_bookings', undefined)).toBe(true);
  });

  it('keeps only a type stored without rooms when the numbers are fixed', () => {
    expect(keepsEmptyRoomType('fixed', { count: 0 })).toBe(true);
    expect(keepsEmptyRoomType('fixed', { count: 2 })).toBe(false);
    expect(keepsEmptyRoomType(undefined, undefined)).toBe(false);
  });
});

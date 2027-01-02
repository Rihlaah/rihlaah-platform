import { describe, expect, it, vi } from 'vitest';

import type { RoomTypeCount } from '@/lib/types';

// The hook module pulls in the browser Supabase client through @/lib/database;
// the pure room-type helpers under test never touch it.
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

const {
  applyRoomTypeField,
  buildRoomTypesFromCounts,
  hasRoomTypeWithoutPlaces,
  presetPlaces,
  toRoomTypeCountInputs,
} =
  await import('@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management');

function storedCount(overrides: Partial<RoomTypeCount>): RoomTypeCount {
  return {
    id: 'rtc-1',
    accommodation_id: 'accom-1',
    room_type: '2-persoons',
    count: 3,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('presetPlaces', () => {
  it('knows the places of every offered room type', () => {
    expect(presetPlaces('1-persoons')).toBe('1');
    expect(presetPlaces('4-persoons')).toBe('4');
  });

  it('leaves an unknown room type for the organizer to fill in', () => {
    expect(presetPlaces('Familiekamer')).toBe('');
  });
});

describe('applyRoomTypeField', () => {
  it('pre-fills the places when a preset room type is picked', () => {
    const entry = { type: '', quantity: '', places: '', remarks: '' };
    expect(applyRoomTypeField(entry, 'type', '3-persoons')).toEqual({
      type: '3-persoons',
      quantity: '',
      places: '3',
      remarks: '',
    });
  });

  it('never overwrites places the organizer already entered', () => {
    const entry = { type: '', quantity: '', places: '5', remarks: '' };
    expect(applyRoomTypeField(entry, 'type', '2-persoons').places).toBe('5');
  });

  it('changes only the edited field', () => {
    const entry = { type: '2-persoons', quantity: '2', places: '2', remarks: '' };
    expect(applyRoomTypeField(entry, 'places', '4')).toEqual({ ...entry, places: '4' });
  });
});

describe('buildRoomTypesFromCounts', () => {
  it('shows the stored places of each room type', () => {
    const entries = buildRoomTypesFromCounts([
      storedCount({ room_type: 'Familiekamer', count: 2, places: 5 }),
    ]);
    expect(entries).toEqual([{ type: 'Familiekamer', quantity: '2', places: '5', remarks: '' }]);
  });

  it('falls back to one place for a row stored before the places column', () => {
    expect(buildRoomTypesFromCounts([storedCount({ places: null })])[0].places).toBe('1');
  });

  it('offers one empty row when the accommodation has no room types yet', () => {
    expect(buildRoomTypesFromCounts([])).toEqual([
      { type: '', quantity: '', places: '', remarks: '' },
    ]);
  });
});

const FIXED = { roomCountMode: 'fixed' as const, storedCounts: [] };
const FROM_BOOKINGS = { roomCountMode: 'from_bookings' as const, storedCounts: [] };

describe('toRoomTypeCountInputs', () => {
  it('sends the places of every requested room type', () => {
    const entries = [
      { type: 'Familiekamer', quantity: '2', places: '5', remarks: 'begane grond' },
      { type: '2-persoons', quantity: '4', places: '2', remarks: '' },
      { type: '', quantity: '', places: '', remarks: '' },
    ];
    expect(toRoomTypeCountInputs(entries, FIXED)).toEqual([
      { room_type: 'Familiekamer', count: 2, places: 5, remarks: 'begane grond' },
      { room_type: '2-persoons', count: 4, places: 2, remarks: undefined },
    ]);
  });
});

describe('hasRoomTypeWithoutPlaces', () => {
  it('flags a requested room type with no places', () => {
    const entries = [{ type: 'Familiekamer', quantity: '2', places: '', remarks: '' }];
    expect(hasRoomTypeWithoutPlaces(entries, FIXED)).toBe(true);
  });

  it('flags places below one', () => {
    const entries = [{ type: 'Familiekamer', quantity: '2', places: '0', remarks: '' }];
    expect(hasRoomTypeWithoutPlaces(entries, FIXED)).toBe(true);
  });

  it('ignores rows the organizer left blank', () => {
    const entries = [{ type: '', quantity: '', places: '', remarks: '' }];
    expect(hasRoomTypeWithoutPlaces(entries, FIXED)).toBe(false);
  });

  it('accepts a fully filled row', () => {
    const entries = [{ type: 'Familiekamer', quantity: '2', places: '5', remarks: '' }];
    expect(hasRoomTypeWithoutPlaces(entries, FIXED)).toBe(false);
  });
});

/** Card #853: a room type without rooms keeps its row, which also holds the price. */
describe('room types without a number of rooms', () => {
  const entry = (quantity: string, places = '3') => [
    { type: '3-persoons', quantity, places, remarks: '' },
  ];
  const saved = [{ room_type: '3-persoons', count: 0, places: 3, remarks: undefined }];

  it.each(['', '0', '-2'])('are saved when the bookings decide (%j)', (quantity) => {
    expect(toRoomTypeCountInputs(entry(quantity), FROM_BOOKINGS)).toEqual(saved);
  });

  it('need their places then', () => {
    expect(hasRoomTypeWithoutPlaces(entry('', ''), FROM_BOOKINGS)).toBe(true);
  });

  it('are left out with fixed numbers, unless they were stored without rooms', () => {
    const stored = (count: number) => ({
      ...FIXED,
      storedCounts: [{ room_type: '3-persoons', count }],
    });
    expect(toRoomTypeCountInputs(entry('0'), FIXED)).toEqual([]);
    expect(toRoomTypeCountInputs(entry('0'), stored(2))).toEqual([]);
    expect(toRoomTypeCountInputs(entry('0'), stored(0))).toEqual(saved);
  });
});

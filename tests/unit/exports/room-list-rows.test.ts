import { describe, expect, it } from 'vitest';

import {
  defaultSelectedAccommodationIds,
  type ExportAccommodation,
  roomListDisabledReason,
  sortAccommodationsForExport,
} from '@/lib/exports/export-rows';

function accommodation(overrides: Partial<ExportAccommodation>): ExportAccommodation {
  return {
    id: 'a1',
    hotel_name: 'Hilton',
    city: 'Mekka',
    check_in_date: '2026-12-05',
    check_out_date: '2026-12-10',
    hasRoomAssignment: true,
    ...overrides,
  };
}

describe('roomListDisabledReason', () => {
  it('asks for an accommodation first', () => {
    expect(roomListDisabledReason([])).toBe('Voeg eerst een accommodatie toe aan deze reis.');
  });

  it('asks for a room list when no accommodation has an assignment', () => {
    expect(roomListDisabledReason([accommodation({ hasRoomAssignment: false })])).toBe(
      'Maak eerst een kamerindeling.',
    );
  });

  it('is enabled when at least one accommodation has an assignment', () => {
    const list = [accommodation({ hasRoomAssignment: false }), accommodation({ id: 'a2' })];
    expect(roomListDisabledReason(list)).toBeNull();
  });
});

describe('room list accommodation helpers', () => {
  it('sorts by check-in date', () => {
    const mekka = accommodation({ id: 'mekka', check_in_date: '2026-12-10' });
    const medina = accommodation({ id: 'medina', check_in_date: '2026-12-05' });
    expect(sortAccommodationsForExport([mekka, medina]).map((item) => item.id)).toEqual([
      'medina',
      'mekka',
    ]);
  });

  it('checks only accommodations with an assignment by default', () => {
    const list = [accommodation({ id: 'a' }), accommodation({ id: 'b', hasRoomAssignment: false })];
    expect(defaultSelectedAccommodationIds(list)).toEqual(['a']);
  });
});

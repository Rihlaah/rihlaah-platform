import { describe, expect, it } from 'vitest';

import {
  groupByBookingReference,
  GroupConsistencyError,
} from '@/lib/services/import/csv-booking-grouper';

import type { ValidatedCsvBookingRow } from '@/lib/services/import/csv-booking-row-schema';

const TRIP_A = '00000000-0000-0000-0000-000000000001';
const TRIP_B = '00000000-0000-0000-0000-000000000099';
const ROOM_A = '00000000-0000-0000-0000-000000000002';

function row(overrides: Partial<ValidatedCsvBookingRow> = {}): ValidatedCsvBookingRow {
  return {
    booking_reference: 'BK001',
    trip_id: TRIP_A,
    pilgrim_first_name: 'A',
    pilgrim_last_name: 'B',
    pilgrim_email: 'a@example.com',
    room_type_count_id: ROOM_A,
    room_type_label: '2-persoons',
    payment_method: 'full',
    ...overrides,
  } as ValidatedCsvBookingRow;
}

describe('groupByBookingReference', () => {
  it('groups rows that share a booking_reference', () => {
    const groups = groupByBookingReference([
      { rowNumber: 2, row: row({ pilgrim_email: 'a@example.com' }) },
      { rowNumber: 3, row: row({ pilgrim_email: 'b@example.com' }) },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].rows).toHaveLength(2);
  });

  it('keeps multiple references as separate groups', () => {
    const groups = groupByBookingReference([
      { rowNumber: 2, row: row({ booking_reference: 'BK001' }) },
      { rowNumber: 3, row: row({ booking_reference: 'BK002', pilgrim_email: 'c@example.com' }) },
    ]);
    expect(groups).toHaveLength(2);
  });

  it('throws when rows in the same group have different trip_id', () => {
    expect(() =>
      groupByBookingReference([
        { rowNumber: 2, row: row({ trip_id: TRIP_A }) },
        { rowNumber: 3, row: row({ trip_id: TRIP_B, pilgrim_email: 'x@example.com' }) },
      ]),
    ).toThrow(GroupConsistencyError);
  });

  it('throws when rows in the same group have different payment_method', () => {
    expect(() =>
      groupByBookingReference([
        { rowNumber: 2, row: row({ payment_method: 'full' }) },
        { rowNumber: 3, row: row({ payment_method: 'deposit', pilgrim_email: 'x@example.com' }) },
      ]),
    ).toThrow(GroupConsistencyError);
  });
});

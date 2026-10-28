import { describe, expect, it } from 'vitest';

import { buildRoomSelection } from '@/lib/services/import/csv-booking-importer';

import type { BookingGroup } from '@/lib/services/import/csv-booking-grouper';
import type { ValidatedCsvBookingRow } from '@/lib/services/import/csv-booking-row-schema';

const ROOM_A = '11111111-1111-4111-8111-111111111111';
const ROOM_B = '22222222-2222-4222-8222-222222222222';

function row(roomId: string, label: string): ValidatedCsvBookingRow {
  return {
    booking_reference: 'BK001',
    trip_id: '00000000-0000-4000-8000-000000000001',
    pilgrim_first_name: 'A',
    pilgrim_last_name: 'B',
    pilgrim_email: `${roomId}@example.com`,
    room_type_count_id: roomId,
    room_type_label: label,
    payment_method: 'full',
  } as ValidatedCsvBookingRow;
}

function group(rows: ValidatedCsvBookingRow[]): BookingGroup {
  return {
    reference: 'BK001',
    tripId: '00000000-0000-4000-8000-000000000001',
    paymentMethod: 'full',
    rows: rows.map((r, index) => ({ rowNumber: index + 2, row: r })),
  };
}

describe('buildRoomSelection', () => {
  it('aggregates rows into one entry when all share a room', () => {
    const result = buildRoomSelection(
      group([row(ROOM_A, '4-persoons'), row(ROOM_A, '4-persoons'), row(ROOM_A, '4-persoons')]),
    );
    expect(result).toEqual([
      { room_type_count_id: ROOM_A, room_type_label: '4-persoons', quantity: 3 },
    ]);
  });

  it('produces one entry per unique room when a booking spans multiple rooms', () => {
    const result = buildRoomSelection(
      group([
        row(ROOM_A, '4-persoons'),
        row(ROOM_A, '4-persoons'),
        row(ROOM_B, '2-persoons'),
        row(ROOM_B, '2-persoons'),
      ]),
    );
    expect(result).toEqual([
      { room_type_count_id: ROOM_A, room_type_label: '4-persoons', quantity: 2 },
      { room_type_count_id: ROOM_B, room_type_label: '2-persoons', quantity: 2 },
    ]);
  });

  it('preserves insertion order of unique rooms', () => {
    const result = buildRoomSelection(
      group([row(ROOM_B, '2-persoons'), row(ROOM_A, '4-persoons'), row(ROOM_B, '2-persoons')]),
    );
    expect(result.map((entry) => entry.room_type_count_id)).toEqual([ROOM_B, ROOM_A]);
  });
});

import { describe, expect, it } from 'vitest';

import {
  buildExtrasSummaryRows,
  UNASSIGNED_PILGRIM_LABEL,
} from '@/lib/booking-extras/extras-summary-rows';

import type { BookingExtrasAssignmentRow } from '@/lib/repositories/booked-extras-repository';

function extra(
  code: string,
  name: string,
  booked: number,
  assignments: { booking_pilgrim_id: string; quantity: number }[],
): BookingExtrasAssignmentRow {
  return {
    extra_code: code,
    extra_name: name,
    booked_quantity: booked,
    assigned_quantity: assignments.reduce((total, entry) => total + entry.quantity, 0),
    show_in_guide_pilgrim_list: false,
    assignments,
  };
}

const pilgrims = [
  { id: 'a', name: 'Zainab' },
  { id: 'b', name: 'Bilal' },
];

const THREE_BOOKED = 3;

describe('buildExtrasSummaryRows', () => {
  it('groups assignments into one row per extra sorted by extra name', () => {
    const rows = buildExtrasSummaryRows(
      [
        extra('lunch', 'Lunch', 1, [{ booking_pilgrim_id: 'a', quantity: 1 }]),
        extra('dinner', 'Diner', THREE_BOOKED, [
          { booking_pilgrim_id: 'a', quantity: 1 },
          { booking_pilgrim_id: 'b', quantity: 2 },
        ]),
      ],
      pilgrims,
    );

    expect(rows.map((row) => [row.extraName, row.quantity, row.pilgrimName])).toEqual([
      ['Diner', THREE_BOOKED, 'Bilal (×2), Zainab'],
      ['Lunch', 1, 'Zainab'],
    ]);
  });

  it('lists every pilgrim of an extra with the summed quantity', () => {
    const rows = buildExtrasSummaryRows(
      [
        extra('dinner', 'Diner', 2, [
          { booking_pilgrim_id: 'a', quantity: 1 },
          { booking_pilgrim_id: 'b', quantity: 1 },
        ]),
      ],
      pilgrims,
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ quantity: 2, pilgrimName: 'Bilal, Zainab' });
  });

  it('adds a muted unassigned row after the grouped row of that extra', () => {
    const rows = buildExtrasSummaryRows(
      [extra('dinner', 'Diner', THREE_BOOKED, [{ booking_pilgrim_id: 'b', quantity: 1 }])],
      pilgrims,
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ quantity: 1, pilgrimName: 'Bilal' });
    expect(rows[1]).toMatchObject({
      quantity: 2,
      pilgrimName: UNASSIGNED_PILGRIM_LABEL,
      isUnassigned: true,
    });
  });

  it('skips zero quantities and falls back for unknown pilgrims', () => {
    const rows = buildExtrasSummaryRows(
      [
        extra('dinner', 'Diner', 1, [
          { booking_pilgrim_id: 'a', quantity: 0 },
          { booking_pilgrim_id: 'x', quantity: 1 },
        ]),
      ],
      pilgrims,
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].pilgrimName).toBe('Onbekend');
  });

  it('shows only the unassigned row for an extra without assignments', () => {
    const rows = buildExtrasSummaryRows([extra('dinner', 'Diner', 2, [])], pilgrims);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ quantity: 2, isUnassigned: true });
  });

  it('returns no rows when there are no extras', () => {
    expect(buildExtrasSummaryRows([], pilgrims)).toEqual([]);
  });
});

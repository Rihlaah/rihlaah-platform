import { describe, expect, it } from 'vitest';

import {
  type AmendmentSnapshot,
  diffAmendmentSnapshots,
} from '@/lib/services/booking/amendment/amendment-snapshot-diff';

const TOTAL_WITH_FEE = 3240;
const OMAR = {
  booking_pilgrim_id: 'p-omar',
  first_name: 'Omar',
  last_name: 'Haddou',
  type: 'main',
  preferred_roomtype: '2-persoonskamer',
};
const LEILA = {
  booking_pilgrim_id: 'p-leila',
  first_name: 'Leila',
  last_name: 'Haddou',
  type: 'companion',
  preferred_roomtype: '2-persoonskamer',
};

function snapshot(overrides: Partial<AmendmentSnapshot> & { booking?: object }): AmendmentSnapshot {
  return {
    pilgrims: [],
    pilgrim_extras: [],
    ...overrides,
    booking: {
      trip_id: 'trip-1',
      trip_name: 'Umrah December',
      trip_start_date: '2026-12-01',
      trip_end_date: '2026-12-12',
      total_amount: 3150,
      discount_amount: 0,
      amendment_fees_amount: 0,
      extras_selection: [{ extra_code: 'bagage', name: 'Extra bagage' }],
      ...overrides.booking,
    },
  };
}

describe('diffAmendmentSnapshots', () => {
  it('A1: lists the added person, his room and his extra, and the new total', () => {
    const before = snapshot({ pilgrims: [OMAR] });
    const after = snapshot({
      pilgrims: [
        OMAR,
        {
          booking_pilgrim_id: 'p-ilyas',
          first_name: 'Ilyas',
          last_name: 'Bakkali',
          type: 'companion',
          preferred_roomtype: '4-persoonskamer',
        },
      ],
      pilgrim_extras: [{ booking_pilgrim_id: 'p-ilyas', extra_code: 'bagage', quantity: 1 }],
      booking: { total_amount: 5240 },
    });

    const diff = diffAmendmentSnapshots(before, after);

    expect(diff.tripChange).toBeNull();
    expect(diff.total).toEqual({ from: 3150, to: 5240 });
    expect(diff.rows).toEqual([
      { category: 'person', label: 'Persoon toegevoegd', was: '-', now: 'Ilyas Bakkali' },
      { category: 'room', label: 'Kamer Ilyas Bakkali', was: '-', now: '4-persoonskamer' },
      { category: 'extra', label: 'Extra bagage - Ilyas Bakkali', was: '-', now: '1x' },
    ]);
  });

  it('A3: a replaced person keeps the row and shows the new name without price change', () => {
    const before = snapshot({ pilgrims: [OMAR, LEILA] });
    const after = snapshot({
      pilgrims: [OMAR, { ...LEILA, first_name: 'Nadia', last_name: 'El Idrissi' }],
    });

    const diff = diffAmendmentSnapshots(before, after);

    expect(diff.rows).toEqual([
      {
        category: 'person',
        label: 'Persoon vervangen',
        was: 'Leila Haddou',
        now: 'Nadia El Idrissi',
      },
    ]);
    expect(diff.total).toEqual({ from: 3150, to: 3150 });
  });

  it('A5: a removed person, his extra and the 90 fee line', () => {
    const before = snapshot({
      pilgrims: [OMAR, LEILA],
      pilgrim_extras: [{ booking_pilgrim_id: 'p-leila', extra_code: 'bagage', quantity: 1 }],
      booking: { total_amount: 3150 },
    });
    const after = snapshot({
      pilgrims: [OMAR],
      booking: { total_amount: 3240, amendment_fees_amount: 90 },
    });

    const diff = diffAmendmentSnapshots(before, after);

    expect(diff.rows.map((row) => row.label)).toEqual([
      'Persoon verwijderd',
      'Kamer Leila Haddou',
      'Extra bagage - Leila Haddou',
      'Wijzigingskosten',
    ]);
    const fee = diff.rows.at(-1);
    expect(fee?.now.replace(/\s/g, ' ')).toBe('€ 90,00');
    expect(diff.total.to).toBe(TOTAL_WITH_FEE);
  });

  it('B1: a room type change shows was and now', () => {
    const before = snapshot({ pilgrims: [OMAR] });
    const after = snapshot({ pilgrims: [{ ...OMAR, preferred_roomtype: '4-persoonskamer' }] });

    expect(diffAmendmentSnapshots(before, after).rows).toEqual([
      {
        category: 'room',
        label: 'Kamer Omar Haddou',
        was: '2-persoonskamer',
        now: '4-persoonskamer',
      },
    ]);
  });

  it('B3: an applied discount and B6: a removed discount', () => {
    const plain = snapshot({ pilgrims: [OMAR] });
    const discounted = snapshot({
      pilgrims: [OMAR],
      booking: { discount_amount: 100, discount_code: 'VROEG100' },
    });

    const applied = diffAmendmentSnapshots(plain, discounted).rows[0];
    const removed = diffAmendmentSnapshots(discounted, plain).rows[0];

    expect(applied?.was).toBe('-');
    expect(applied?.now).toContain('VROEG100');
    expect(removed?.was).toContain('VROEG100');
    expect(removed?.now).toBe('-');
  });

  it('C2: replacing the main booker shows the swap of the same row', () => {
    const before = snapshot({ pilgrims: [OMAR] });
    const after = snapshot({
      pilgrims: [{ ...OMAR, first_name: 'Karim', last_name: 'Ouazzani' }],
    });

    expect(diffAmendmentSnapshots(before, after).rows).toEqual([
      { category: 'person', label: 'Persoon vervangen', was: 'Omar Haddou', now: 'Karim Ouazzani' },
    ]);
  });

  it('D3: a trip change gives the old and new trip with dates', () => {
    const before = snapshot({ pilgrims: [OMAR] });
    const after = snapshot({
      pilgrims: [OMAR],
      booking: {
        trip_id: 'trip-2',
        trip_name: 'Umrah Februari',
        trip_start_date: '2027-02-03',
        trip_end_date: '2027-02-14',
      },
    });

    expect(diffAmendmentSnapshots(before, after).tripChange).toEqual({
      from: 'Umrah December (1 december 2026 - 12 december 2026)',
      to: 'Umrah Februari (3 februari 2027 - 14 februari 2027)',
    });
  });

  it('returns no rows when nothing changed', () => {
    const same = snapshot({ pilgrims: [OMAR] });

    expect(diffAmendmentSnapshots(same, same).rows).toEqual([]);
  });
});

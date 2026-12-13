import { describe, expect, it } from 'vitest';

import {
  buildExtraFilterOptions,
  countPilgrimExtras,
  formatPilgrimExtras,
  indexExtrasByPilgrim,
  pilgrimHasExtra,
  type TripPilgrimExtraRow,
} from '@/lib/booking-extras/trip-extras-list';

function row(overrides: Partial<TripPilgrimExtraRow>): TripPilgrimExtraRow {
  return {
    booking_id: 'booking-1',
    booking_pilgrim_id: 'bp-1',
    pilgrim_id: 'pilgrim-1',
    first_name: 'Aisha',
    last_name: 'Jansen',
    extra_code: 'dinner',
    extra_name: 'Diner',
    quantity: 1,
    show_in_guide_pilgrim_list: false,
    ...overrides,
  };
}

describe('indexExtrasByPilgrim', () => {
  it('groups rows per pilgrim and sums a repeated extra', () => {
    const index = indexExtrasByPilgrim([
      row({}),
      row({ extra_code: 'bag', extra_name: 'Extra bagage', quantity: 3 }),
      row({ booking_pilgrim_id: 'bp-9', quantity: 2 }),
      row({ pilgrim_id: 'pilgrim-2' }),
    ]);

    expect(index.get('pilgrim-1')).toEqual([
      { extraCode: 'dinner', extraName: 'Diner', quantity: 3 },
      { extraCode: 'bag', extraName: 'Extra bagage', quantity: 3 },
    ]);
    expect(index.get('pilgrim-2')).toHaveLength(1);
  });

  it('skips rows without a pilgrim id', () => {
    expect(indexExtrasByPilgrim([row({ pilgrim_id: null })]).size).toBe(0);
  });
});

describe('formatPilgrimExtras and countPilgrimExtras', () => {
  const extras = [
    { extraCode: 'dinner', extraName: 'Diner', quantity: 1 },
    { extraCode: 'bag', extraName: 'Extra bagage', quantity: 3 },
  ];

  it('lists names with quantities', () => {
    expect(formatPilgrimExtras(extras)).toBe('Diner ×1, Extra bagage ×3');
  });

  it('counts the different extras, zero when none', () => {
    expect(countPilgrimExtras(extras)).toBe(2);
    expect(countPilgrimExtras(undefined)).toBe(0);
  });
});

describe('buildExtraFilterOptions', () => {
  it('labels with the pilgrim count and sorts by name', () => {
    const options = buildExtraFilterOptions([
      {
        extra_code: 'dinner',
        extra_name: 'Diner',
        pilgrim_count: 38,
        total_quantity: 40,
        show_in_guide_pilgrim_list: true,
      },
      {
        extra_code: 'bag',
        extra_name: 'Extra bagage',
        pilgrim_count: 4,
        total_quantity: 9,
        show_in_guide_pilgrim_list: false,
      },
    ]);

    expect(options).toEqual([
      { value: 'dinner', label: 'Diner (38)' },
      { value: 'bag', label: 'Extra bagage (4)' },
    ]);
  });
});

describe('pilgrimHasExtra', () => {
  const index = indexExtrasByPilgrim([row({})]);

  it('keeps everyone without a selected extra', () => {
    expect(pilgrimHasExtra(index, 'someone-else', null)).toBe(true);
  });

  it('keeps only pilgrims holding the selected extra', () => {
    expect(pilgrimHasExtra(index, 'pilgrim-1', 'dinner')).toBe(true);
    expect(pilgrimHasExtra(index, 'pilgrim-1', 'bag')).toBe(false);
    expect(pilgrimHasExtra(index, 'someone-else', 'dinner')).toBe(false);
  });
});

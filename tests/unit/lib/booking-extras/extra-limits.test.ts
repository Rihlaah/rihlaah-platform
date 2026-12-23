import { describe, expect, it } from 'vitest';

import {
  canAddExtra,
  clampExtraSelection,
  countAllPersons,
  stepExtraSelection,
} from '@/lib/booking-extras/extra-limits';

const EXTRAS: Record<string, { category: string; max_per_person?: number | null }> = {
  dinner: { category: 'dinner' },
  suitcase: { category: 'baggage' },
};
const findExtra = (key: string) => EXTRAS[key] ?? null;

const MANY = 9;
const EXPECTED_TRAVELLERS = 3;

describe('extra limits on the booking page (card #795)', () => {
  it('counts every traveller', () => {
    expect(countAllPersons({ Volwassenen: 2, "Baby's": 1 })).toBe(EXPECTED_TRAVELLERS);
  });

  it('stops the plus button at max x persons', () => {
    expect(canAddExtra(EXTRAS.dinner, 1, 2)).toBe(true);
    expect(canAddExtra(EXTRAS.dinner, 2, 2)).toBe(false);
    expect(canAddExtra(EXTRAS.suitcase, MANY, 2)).toBe(true);
  });

  it('does not step past the maximum', () => {
    const change = { findExtra, personCount: 2 };
    expect(stepExtraSelection({ dinner: 2 }, { ...change, key: 'dinner', delta: 1 })).toEqual({
      dinner: 2,
    });
    expect(stepExtraSelection({}, { ...change, key: 'suitcase', delta: 4 })).toEqual({
      suitcase: 4,
    });
    expect(stepExtraSelection({ dinner: 0 }, { ...change, key: 'dinner', delta: -1 })).toEqual({
      dinner: 0,
    });
  });

  it('lowers the chosen quantity when a person is removed', () => {
    const selected = { dinner: 2, suitcase: 4 };
    expect(clampExtraSelection(selected, findExtra, 1)).toEqual({ dinner: 1, suitcase: 4 });
    expect(clampExtraSelection(selected, findExtra, 2)).toBe(selected);
  });
});

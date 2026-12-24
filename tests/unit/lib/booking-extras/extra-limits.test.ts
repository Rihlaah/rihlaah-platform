import { describe, expect, it } from 'vitest';

import {
  canAddExtra,
  clampExtraSelection,
  countAllPersons,
  countExtraPersons,
  stepExtraSelection,
} from '@/lib/booking-extras/extra-limits';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

const EXTRAS: Record<string, { category: string; max_per_person?: number | null }> = {
  dinner: { category: 'dinner' },
  suitcase: { category: 'baggage' },
};
const findExtra = (key: string) => EXTRAS[key] ?? null;

const MANY = 9;
const EXPECTED_TRAVELLERS = 3;

const persons = (count: number) => ({ all: count, withBed: count });

describe('extra limits on the booking page (card #795)', () => {
  it('counts every traveller', () => {
    expect(countAllPersons({ Volwassenen: 2, "Baby's": 1 })).toBe(EXPECTED_TRAVELLERS);
  });

  it('stops the plus button at max x persons', () => {
    expect(canAddExtra(EXTRAS.dinner, 1, persons(2))).toBe(true);
    expect(canAddExtra(EXTRAS.dinner, 2, persons(2))).toBe(false);
    expect(canAddExtra(EXTRAS.suitcase, MANY, persons(2))).toBe(true);
  });

  it('does not step past the maximum', () => {
    const change = { findExtra, persons: persons(2) };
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
    expect(clampExtraSelection(selected, findExtra, persons(1))).toEqual({
      dinner: 1,
      suitcase: 4,
    });
    expect(clampExtraSelection(selected, findExtra, persons(2))).toBe(selected);
  });
});

describe('the upgrade limit (card #802): persons with a bed', () => {
  const upgrade = { category: 'hotel_upgrade', trip_accommodation_id: 'address' };
  const family = countExtraPersons({ Volwassenen: 2, "Baby's": 1 }, DEFAULT_PERSON_TYPES);

  it('counts a baby as a person but not as a bed', () => {
    expect(family).toEqual({ all: 3, withBed: 2 });
  });

  it('stops the upgrade at the persons with a bed', () => {
    expect(canAddExtra(upgrade, 1, family)).toBe(true);
    expect(canAddExtra(upgrade, 2, family)).toBe(false);
  });

  it('keeps counting every person for other extras', () => {
    expect(canAddExtra(EXTRAS.dinner, 2, family)).toBe(true);
  });

  it('lowers the upgrade when a bed disappears', () => {
    const lookup = () => upgrade;
    expect(clampExtraSelection({ upgrade: 3 }, lookup, family)).toEqual({ upgrade: 2 });
  });
});

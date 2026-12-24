import { describe, expect, it } from 'vitest';

import {
  applyExtraCategory,
  defaultMaxPerPerson,
  maxExtraQuantity,
  resolveMaxPerPerson,
  withExplicitMaxPerPerson,
} from '@/lib/booking-settings/booking-categories';

describe('max per person of an extra (card #795)', () => {
  it('defaults to unlimited for baggage and other, otherwise 1', () => {
    expect(defaultMaxPerPerson('baggage')).toBeNull();
    expect(defaultMaxPerPerson('other')).toBeNull();
    expect(defaultMaxPerPerson('dinner')).toBe(1);
    expect(defaultMaxPerPerson(undefined)).toBe(1);
  });

  it('fills a missing key by category and never refills an explicit null', () => {
    expect(resolveMaxPerPerson({ category: 'baggage' })).toBeNull();
    expect(resolveMaxPerPerson({ category: 'visa' })).toBe(1);
    expect(resolveMaxPerPerson({ category: 'visa', max_per_person: null })).toBeNull();
    expect(resolveMaxPerPerson({ category: 'baggage', max_per_person: 1 })).toBe(1);
  });

  it('limits the booking total to max x number of persons', () => {
    expect(maxExtraQuantity({ category: 'dinner' }, 2)).toBe(2);
    expect(maxExtraQuantity({ category: 'baggage' }, 2)).toBe(Number.POSITIVE_INFINITY);
    expect(maxExtraQuantity({ category: 'dinner' }, 0)).toBe(0);
  });

  it('prefills the maximum when a category is chosen', () => {
    expect(applyExtraCategory({ name: 'A', max_per_person: 1 }, 'baggage')).toEqual({
      name: 'A',
      category: 'baggage',
      max_per_person: null,
    });
    expect(applyExtraCategory({ name: 'A' }, 'dinner').max_per_person).toBe(1);
  });

  it('writes the key explicitly on save', () => {
    expect(withExplicitMaxPerPerson({ category: 'other' })).toEqual({
      category: 'other',
      max_per_person: null,
    });
  });
});

import { describe, expect, it } from 'vitest';

import { seasonSlugWithoutMonth } from '@/lib/services/hajj/season-slug-without-month';

// Card #683 finding 2026-12-11: old month URLs map to the slug without the month.
describe('seasonSlugWithoutMonth', () => {
  it('drops the Dutch month before the year', () => {
    expect(seasonSlugWithoutMonth('hadj-mei-2027')).toBe('hadj-2027');
    expect(seasonSlugWithoutMonth('hadj-april-2028')).toBe('hadj-2028');
    expect(seasonSlugWithoutMonth('hajj-premium-december-2029')).toBe('hajj-premium-2029');
  });

  it('keeps the -2, -3 suffix', () => {
    expect(seasonSlugWithoutMonth('hadj-mei-2027-2')).toBe('hadj-2027-2');
  });

  it('is null for a slug without a month', () => {
    expect(seasonSlugWithoutMonth('hadj-2027')).toBeNull();
    expect(seasonSlugWithoutMonth('eigen-slug')).toBeNull();
    expect(seasonSlugWithoutMonth('mei-2027')).toBeNull();
  });
});

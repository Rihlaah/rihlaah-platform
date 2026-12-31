import { describe, expect, it } from 'vitest';

import { seasonYear } from '@/lib/services/hajj/season-year';

// The year in the title of the packages overview.

describe('seasonYear', () => {
  it('takes the year of the expected start date', () => {
    expect(seasonYear({ label: 'Hadj', expectedStartDate: '2027-05-01' })).toBe('2027');
  });

  it('reads it from the name without a date', () => {
    expect(seasonYear({ label: 'Hadj mei 2028', expectedStartDate: null })).toBe('2028');
    expect(seasonYear({ label: 'Hadj 1449', expectedStartDate: null })).toBeNull();
  });
});

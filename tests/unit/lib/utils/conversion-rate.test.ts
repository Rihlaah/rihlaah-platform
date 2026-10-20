import { describe, expect, it } from 'vitest';

import { percentageOfViews } from '@/lib/utils/conversion-rate';

const FOUR_BOOKINGS = 4;
const TWO_VIEWS = 2;
const FOUR_VIEWS = 4;
const ONE_BOOKING = 1;
const THREE_BOOKINGS = 3;
const QUARTER = 25;
const FULL = 100;

describe('percentageOfViews', () => {
  it('returns the share of views', () => {
    expect(percentageOfViews(ONE_BOOKING, FOUR_VIEWS)).toBe(QUARTER);
  });

  it('is 0 when there are no views', () => {
    expect(percentageOfViews(THREE_BOOKINGS, 0)).toBe(0);
  });

  it('never exceeds 100', () => {
    expect(percentageOfViews(FOUR_BOOKINGS, TWO_VIEWS)).toBe(FULL);
  });
});

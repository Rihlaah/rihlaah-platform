import { describe, expect, it } from 'vitest';

import { percentageOfViews } from '@/lib/utils/conversion-rate';

describe('percentageOfViews', () => {
  it('returns the share of views', () => {
    expect(percentageOfViews(1, 4)).toBe(25);
  });

  it('is 0 when there are no views', () => {
    expect(percentageOfViews(3, 0)).toBe(0);
  });

  it('never exceeds 100', () => {
    expect(percentageOfViews(4, 2)).toBe(100);
  });
});

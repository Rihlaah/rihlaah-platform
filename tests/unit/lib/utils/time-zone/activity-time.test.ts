import { describe, expect, it } from 'vitest';

import { isFlightActivity } from '@/lib/utils/time-zone/activity-time';

describe('isFlightActivity', () => {
  it('is true only for the category "Vlucht"', () => {
    expect(isFlightActivity('Vlucht')).toBe(true);
    expect(isFlightActivity('Actie')).toBe(false);
    expect(isFlightActivity(null)).toBe(false);
    expect(isFlightActivity(undefined)).toBe(false);
  });
});

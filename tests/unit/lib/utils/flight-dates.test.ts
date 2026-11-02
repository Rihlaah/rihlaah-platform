import { describe, expect, it } from 'vitest';

import { arrivesNextDay } from '@/lib/utils/flight-dates';

describe('arrivesNextDay', () => {
  it('is true when the arrival clock time is earlier than the departure', () => {
    expect(arrivesNextDay('22:30', '04:15')).toBe(true);
  });

  it('is false when the arrival is later the same day', () => {
    expect(arrivesNextDay('08:00', '13:45')).toBe(false);
  });

  it('is false when departure and arrival times are equal', () => {
    expect(arrivesNextDay('10:00', '10:00')).toBe(false);
  });

  it('ignores seconds from database time values', () => {
    expect(arrivesNextDay('23:50:00', '00:10:00')).toBe(true);
  });

  it('is false when either time is missing', () => {
    expect(arrivesNextDay(null, '04:15')).toBe(false);
    expect(arrivesNextDay('22:30', undefined)).toBe(false);
    expect(arrivesNextDay('', '')).toBe(false);
  });
});

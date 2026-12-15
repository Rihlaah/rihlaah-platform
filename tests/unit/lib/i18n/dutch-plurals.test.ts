import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import { formatDayOffset } from '@/lib/utils/time-zone/flight-timing';

// Card #703: the Dutch plurals read exactly as they did before translation.

describe('Dutch plurals', () => {
  it('writes the day offset of a flight as "+1 dag", "+2 dagen" and "−1 dag"', () => {
    expect(formatDayOffset(1)).toBe('+1 dag');
    expect(formatDayOffset(2)).toBe('+2 dagen');
    expect(formatDayOffset(-1)).toBe('−1 dag');
  });

  it('writes the nights of a city as "1 nacht" and "2 nachten"', () => {
    const translate = dutchText('trips.create.timeline');
    expect(translate('nights', { count: 1 })).toBe('1 nacht');
    expect(translate('nights', { count: 2 })).toBe('2 nachten');
  });
});

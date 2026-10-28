import { describe, expect, it } from 'vitest';

import { getSuccessVariant } from '@/lib/utils/booking-success-variant';

describe('getSuccessVariant', () => {
  it('returns cancelled for a cancelled booking', () => {
    expect(getSuccessVariant({ booking_status: 'cancelled' })).toBe('cancelled');
  });

  it.each(['confirmed', 'pending', null, undefined])('returns confirmation for %s', (status) => {
    expect(getSuccessVariant({ booking_status: status })).toBe('confirmation');
  });
});

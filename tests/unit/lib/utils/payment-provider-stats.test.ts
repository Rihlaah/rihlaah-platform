import { describe, expect, it } from 'vitest';

import { countBookingsWithProvider } from '@/lib/utils/payment-provider-stats';

const bookings = [
  { payment_provider: 'online' },
  { payment_provider: 'Online' },
  { payment_provider: 'ideal' },
  { payment_provider: null },
];

describe('countBookingsWithProvider', () => {
  it('counts online bookings case-insensitively', () => {
    expect(countBookingsWithProvider(bookings, ['online'])).toBe(2);
  });

  it('matches any of the given keys and ignores bookings without a provider', () => {
    expect(countBookingsWithProvider(bookings, ['ideal', 'online'])).toBe(3);
    expect(countBookingsWithProvider(bookings, ['sofort'])).toBe(0);
  });
});

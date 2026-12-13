import { describe, expect, it } from 'vitest';

import {
  isCashBooking,
  resolveBookingResultState,
} from '@/lib/services/booking/booking-result-state';

function booking(overrides: Record<string, string | null> = {}) {
  return {
    booking_status: 'pending',
    payment_status: 'unpaid',
    payment_method: 'full',
    payment_provider: 'ideal',
    ...overrides,
  };
}

describe('resolveBookingResultState (card #445)', () => {
  it('shows "processing" for an unpaid online booking, whatever the URL says', () => {
    expect(resolveBookingResultState(booking())).toBe('processing');
  });

  it.each(['paid', 'deposit_paid', 'overpaid'])(
    'shows the thank-you for payment_status %s',
    (status) => {
      const result = resolveBookingResultState(booking({ payment_status: status }));
      expect(result).toBe('paid');
    },
  );

  it('shows the cash notice for an unpaid cash booking', () => {
    expect(resolveBookingResultState(booking({ payment_provider: 'cash' }))).toBe('cash_received');
  });

  it('lets a cancellation win over any payment state', () => {
    const cancelled = booking({ booking_status: 'cancelled', payment_status: 'paid' });
    expect(resolveBookingResultState(cancelled)).toBe('cancelled');
  });

  it('recognises the legacy Dutch cash label', () => {
    expect(isCashBooking(booking({ payment_provider: 'Contant betalen op kantoor' }))).toBe(true);
  });
});

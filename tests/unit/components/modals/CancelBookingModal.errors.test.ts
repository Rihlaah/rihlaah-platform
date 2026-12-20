import { describe, expect, it, vi } from 'vitest';

import { API_ERROR_CODES } from '@/lib/helpers/api-error';
import { executeSubmitCancellation } from '@/components/modals/CancelBookingModal';

vi.mock('@/hooks/queries/useBookings', () => ({ useBooking: vi.fn(), useCancelBooking: vi.fn() }));

// UC-PLAT-180: the error mapping reads the `bookings` namespace, not `bookings.cancel`.
function setup(error: unknown) {
  const setError = vi.fn();
  const translateCancel = vi.fn((key: string) => `bookings.cancel.${key}`);
  const translateBookings = vi.fn((key: string) => `bookings.${key}`);
  return {
    setError,
    translateCancel,
    run: () =>
      executeSubmitCancellation({
        cancelBookingMutation: vi.fn().mockRejectedValue(error),
        bookingId: 'booking-1',
        refundAction: 'no_refund',
        refundAmount: '',
        totalPaid: 0,
        reason: '',
        onClose: vi.fn(),
        setLoading: vi.fn(),
        setError,
        setSuccessData: vi.fn(),
        translate: translateCancel,
        translateBookings,
      }),
  };
}

describe('executeSubmitCancellation error mapping', () => {
  it('translates a known API error with the bookings namespace', async () => {
    const { run, setError } = setup(new Error(API_ERROR_CODES.BOOKING_ALREADY_CANCELLED.message));
    await run();
    expect(setError).toHaveBeenLastCalledWith('bookings.apiErrors.BOOKING_ALREADY_CANCELLED');
  });

  it('falls back to bookings.cancel.failed for a non-Error rejection', async () => {
    const { run, setError } = setup('boom');
    await run();
    expect(setError).toHaveBeenLastCalledWith('bookings.cancel.failed');
  });
});

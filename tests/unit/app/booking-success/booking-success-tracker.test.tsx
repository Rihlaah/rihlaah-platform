import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const trackEvent = vi.fn(async () => undefined);
const trackGaEvent = vi.fn();
const analytics = { sessionId: 'sess-1' as string | null };

vi.mock('@/hooks/useBookingAnalytics', () => ({
  useBookingAnalytics: () => ({ trackEvent, sessionId: analytics.sessionId }),
}));
vi.mock('@/lib/analytics/ga', () => ({ trackGaEvent }));

const { default: BookingSuccessTracker } =
  await import('@/app/(public)/booking/success/BookingSuccessTracker');

const PROPS = {
  tripId: 'trip-1',
  bookingId: 'bk-1',
  bookingNumber: 'RH-1001',
  totalAmount: 1000,
  tripSlug: 'umrah',
  tripName: 'Umrah',
};

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  analytics.sessionId = 'sess-1';
});

describe('BookingSuccessTracker (card #480)', () => {
  it('sends purchase_completed once with the booking number and total', () => {
    const { rerender } = render(<BookingSuccessTracker {...PROPS} />);
    rerender(<BookingSuccessTracker {...PROPS} />);

    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith(
      'purchase_completed',
      expect.objectContaining({ transaction_id: 'RH-1001', value: 1000 }),
    );
    expect(trackGaEvent).toHaveBeenCalledWith(
      'purchase',
      expect.objectContaining({ transaction_id: 'RH-1001', value: 1000 }),
    );
  });

  it('waits for the analytics session before sending', () => {
    analytics.sessionId = null;
    render(<BookingSuccessTracker {...PROPS} />);

    expect(trackEvent).not.toHaveBeenCalled();
  });

  it('does not send again in the same browser session', () => {
    render(<BookingSuccessTracker {...PROPS} />);
    render(<BookingSuccessTracker {...PROPS} />);

    expect(trackEvent).toHaveBeenCalledTimes(1);
  });
});

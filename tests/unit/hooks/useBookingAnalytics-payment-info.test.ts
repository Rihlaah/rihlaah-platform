// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { trackGaEvent } from '@/lib/analytics/ga';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

vi.mock('@/lib/analytics/ga', () => ({ trackGaEvent: vi.fn() }));
vi.mock('@/app/actions/analytics', () => ({
  logAnalyticsEvent: vi.fn().mockResolvedValue(undefined),
}));

const GA_CONTEXT = { tripSlug: 'umrah-2026', tripName: 'Umrah 2026', bookingTotal: 3075 };

function renderAnalytics() {
  return renderHook(() => useBookingAnalytics('trip-1', GA_CONTEXT));
}

function sentGaEventNames(): string[] {
  return vi.mocked(trackGaEvent).mock.calls.map(([name]) => name);
}

describe('useBookingAnalytics add_payment_info mirror', () => {
  beforeEach(() => {
    vi.mocked(trackGaEvent).mockClear();
  });

  it('sends add_payment_info with the submitted method when the visitor kept the default', async () => {
    const { result } = renderAnalytics();

    await act(() => result.current.trackEvent('purchase_attempt', { method: 'ideal' }));

    expect(sentGaEventNames()).toEqual(['view_item', 'add_payment_info', 'purchase_attempt']);
    expect(trackGaEvent).toHaveBeenCalledWith('add_payment_info', {
      currency: 'EUR',
      value: 3075,
      payment_type: 'ideal',
    });
  });

  it('does not send add_payment_info again on submit after a payment method change', async () => {
    const { result } = renderAnalytics();

    await act(() =>
      result.current.trackEvent('interaction_payment_method', { method: 'bancontact' }),
    );
    await act(() => result.current.trackEvent('purchase_attempt', { method: 'bancontact' }));

    expect(sentGaEventNames()).toEqual(['view_item', 'add_payment_info', 'purchase_attempt']);
  });

  it('sends the pending add_payment_info only once across repeated submits', async () => {
    const { result } = renderAnalytics();

    await act(() => result.current.trackEvent('purchase_attempt', { method: 'ideal' }));
    await act(() => result.current.trackEvent('purchase_attempt', { method: 'ideal' }));

    expect(sentGaEventNames().filter((name) => name === 'add_payment_info')).toHaveLength(1);
  });

  it('sends no add_payment_info on submit without a payment method', async () => {
    const { result } = renderAnalytics();

    await act(() => result.current.trackEvent('purchase_attempt'));

    expect(sentGaEventNames()).toEqual(['view_item', 'purchase_attempt']);
  });
});

import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pollPaymentStatus = vi.fn();
vi.mock('@/lib/services/payment/payment-status-poller', () => ({ pollPaymentStatus }));

const { default: ReturnPoller } = await import('@/components/public/ReturnPoller');
const { intlWrapper } = await import('../../../stubs/intl-wrapper');

const wrapper = await intlWrapper('nl');

const PROPS = {
  paymentId: 'pay-1',
  bookingId: 'booking-1',
  paidUrl: '/booking/success?booking_id=booking-1',
  failedUrl: '/booking/cancel?booking_id=booking-1',
  fallbackUrl: '/booking/success?booking_id=booking-1',
  contact: { email: 'info@example.nl', phone: '0201234567' },
};

const originalLocation = window.location;
const replace = vi.fn();

beforeEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: { replace } });
});

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  vi.clearAllMocks();
});

describe('ReturnPoller', () => {
  it('polls by payment id and follows the paid target', async () => {
    pollPaymentStatus.mockResolvedValue('paid');
    render(<ReturnPoller {...PROPS} />, { wrapper });

    await waitFor(() => expect(replace).toHaveBeenCalledWith(PROPS.paidUrl));
    expect(pollPaymentStatus.mock.calls[0][0].query).toEqual({ paymentId: 'pay-1' });
  });

  it('follows the failed target', async () => {
    pollPaymentStatus.mockResolvedValue('failed');
    render(<ReturnPoller {...PROPS} />, { wrapper });

    await waitFor(() => expect(replace).toHaveBeenCalledWith(PROPS.failedUrl));
  });

  it('shows the fallback link and contact line after the last attempt', async () => {
    pollPaymentStatus.mockResolvedValue('exhausted');
    render(<ReturnPoller {...PROPS} />, { wrapper });

    expect(await screen.findByText('Nog geen bevestiging ontvangen')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bekijk de status van uw boeking' })).toHaveAttribute(
      'href',
      PROPS.fallbackUrl,
    );
    expect(screen.getByRole('link', { name: 'info@example.nl' })).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('polls by booking id when there is no payment id', async () => {
    pollPaymentStatus.mockResolvedValue('exhausted');
    render(<ReturnPoller {...PROPS} paymentId={undefined} />, { wrapper });

    await screen.findByText('Nog geen bevestiging ontvangen');
    expect(pollPaymentStatus.mock.calls[0][0].query).toEqual({ bookingId: 'booking-1' });
  });

  it('moves on to the exhausted target when one is given', async () => {
    pollPaymentStatus.mockResolvedValue('exhausted');
    render(<ReturnPoller {...PROPS} exhaustedUrl={PROPS.failedUrl} />, { wrapper });

    await waitFor(() => expect(replace).toHaveBeenCalledWith(PROPS.failedUrl));
  });
});

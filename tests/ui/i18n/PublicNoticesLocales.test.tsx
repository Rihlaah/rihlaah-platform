import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { formatCurrency } from '@/lib/i18n/format';
import AlreadyPaidContent from '@/components/booking/AlreadyPaidContent';
import BasicCancelRetryForm from '@/components/booking/BasicCancelRetryForm';
import BookingErrorAlert from '@/components/booking/BookingErrorAlert';
import CancelledBookingContent from '@/components/booking/CancelledBookingContent';
import OnlinePaymentUnavailableNotice from '@/components/booking/OnlinePaymentUnavailableNotice';
import PendingBookingNotice from '@/components/booking/PendingBookingNotice';
import TermsHint from '@/components/booking/TermsHint';

import { intlWrapper } from '../../stubs/intl-wrapper';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

// Card #703: the notices of the default booking flow in English and Arabic. The
// Dutch copy is covered by the tests of each component.

describe('booking notices in English', () => {
  it('words the error alert, the terms hint and the unavailable notice', async () => {
    const wrapper = await intlWrapper('en');
    render(<BookingErrorAlert message="Failed" onRetry={vi.fn()} onDismiss={vi.fn()} />, {
      wrapper,
    });
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();

    render(<TermsHint termsAccepted={false} />, { wrapper });
    expect(screen.getByText('Accept the general terms and conditions to book')).toBeInTheDocument();

    render(<OnlinePaymentUnavailableNotice />, { wrapper });
    expect(
      screen.getByText(
        'Online payment is not possible at the moment. Contact the travel organisation.',
      ),
    ).toBeInTheDocument();
  });

  it('keeps the confirm label of a price change as given', async () => {
    render(
      <BookingErrorAlert
        message="Price changed"
        retryLabel="Confirm and pay"
        onRetry={vi.fn()}
        onDismiss={vi.fn()}
      />,
      { wrapper: await intlWrapper('en') },
    );
    expect(screen.getByRole('button', { name: 'Confirm and pay' })).toBeInTheDocument();
  });

  it('says a booking is already paid and joins the contact methods', async () => {
    const { container } = render(
      <AlreadyPaidContent
        bookingUrl="/booking/success?booking_id=bk-1"
        organizationEmail="info@demo.nl"
        organizationPhone="020 1234567"
        secondaryColor="#fff"
        backgroundColor="#eee"
      />,
      { wrapper: await intlWrapper('en') },
    );
    expect(screen.getByText('Your booking has already been paid.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to your booking' })).toBeInTheDocument();
    expect(container.textContent).toContain(
      'Questions? You can email us at info@demo.nl or call us on 020 1234567.',
    );
  });

  it('explains a cancelled booking without a closing period after the contact line', async () => {
    const { container } = render(
      <CancelledBookingContent
        organizationEmail="info@demo.nl"
        organizationPhone={null}
        secondaryColor="#fff"
      />,
      { wrapper: await intlWrapper('en') },
    );
    expect(screen.getByRole('heading', { name: 'This booking has been cancelled' })).toBeVisible();
    expect(container.textContent).toContain('For questions you can email us at info@demo.nl');
  });

  it('shows the open booking notice with its two actions', async () => {
    render(<PendingBookingNotice bookingId="bk-1" paymentMethod="full" />, {
      wrapper: await intlWrapper('en'),
    });
    expect(screen.getByText('You still have an open booking for this trip.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Complete booking' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start a new booking' }));
  });

  it('retries a payment with the amount in English notation', async () => {
    render(
      <BasicCancelRetryForm
        bookingId="bk-1"
        orgSlug="demo"
        paymentProviders={{ online: true }}
        initialProvider="online"
        paymentMethod="full"
        amountDue={1234.5}
        buttonColor={null}
      />,
      { wrapper: await intlWrapper('en') },
    );
    expect(screen.getByText('Amount due: €1,234.50')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay again' })).toBeInTheDocument();
  });
});

describe('booking notices in Arabic', () => {
  it('words the notices and isolates the amount left-to-right', async () => {
    const wrapper = await intlWrapper('ar');
    render(<TermsHint termsAccepted={false} />, { wrapper });
    expect(
      screen.getByText('يجب الموافقة على الشروط والأحكام العامة لإتمام الحجز'),
    ).toBeInTheDocument();

    render(
      <BasicCancelRetryForm
        bookingId="bk-1"
        orgSlug="demo"
        paymentProviders={{ online: true }}
        initialProvider="online"
        paymentMethod="full"
        amountDue={1234.5}
        buttonColor={null}
      />,
      { wrapper },
    );
    expect(screen.getByText(/المبلغ المستحق/).textContent).toBe(
      `المبلغ المستحق: \u2068${formatCurrency(1234.5, 'ar')}\u2069`,
    );
    expect(screen.getByRole('button', { name: 'إعادة الدفع' })).toBeInTheDocument();
  });

  it('says a booking is already paid', async () => {
    render(
      <AlreadyPaidContent
        bookingUrl="/booking/success?booking_id=bk-1"
        organizationEmail={null}
        organizationPhone={null}
        secondaryColor="#fff"
        backgroundColor="#eee"
      />,
      { wrapper: await intlWrapper('ar') },
    );
    expect(screen.getByText('تم دفع حجزك بالفعل.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'الانتقال إلى حجزك' })).toBeInTheDocument();
  });
});

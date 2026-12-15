import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import CelebrityHolidaysHadjPayment from '@/components/booking/templates/CelebrityHolidaysHadjPayment';
import DemoTravelsPayment from '@/components/booking/templates-demo-travels/DemoTravelsPayment';

import { intlRenderers } from '../../stubs/intl-render';

import PaymentSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

const { render } = intlRenderers();

vi.mock('next/font/google', () => {
  const font = () => ({ className: 'font-mock', variable: 'font-variable-mock' });
  return { Cinzel: font, Work_Sans: font, Oswald: font };
});

const MESSAGE = 'Het starten van de betaling is mislukt. Probeer het opnieuw.';
const PROVIDERS = { ideal: true, cash: true };
const trackEvent = vi.fn().mockResolvedValue(undefined);

describe('checkout error under the Boeken button (card #319)', () => {
  it('shows it in the default PaymentSection', () => {
    render(
      <PaymentSection
        paymentProviders={PROVIDERS}
        paymentProvider="ideal"
        setPaymentProvider={vi.fn()}
        termsAccepted
        setTermsAccepted={vi.fn()}
        isBooking={false}
        onBook={vi.fn()}
        bookingError={MESSAGE}
        onDismissBookingError={vi.fn()}
        trackEvent={trackEvent}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(MESSAGE);
    expect(screen.getByRole('button', { name: 'Opnieuw proberen' })).toBeInTheDocument();
  });

  it('shows it in the CelebrityHolidaysHadj template', () => {
    render(
      <CelebrityHolidaysHadjPayment
        paymentProviders={PROVIDERS}
        paymentProvider="ideal"
        setPaymentProvider={vi.fn()}
        setTermsAccepted={vi.fn()}
        isBooking={false}
        onBook={vi.fn()}
        bookingError={MESSAGE}
        onDismissBookingError={vi.fn()}
        trackEvent={trackEvent}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(MESSAGE);
  });

  it('shows nothing without an error', () => {
    render(
      <DemoTravelsPayment
        paymentProviders={PROVIDERS}
        paymentProvider="ideal"
        setPaymentProvider={vi.fn()}
        termsAccepted
        onTermsChange={vi.fn()}
        isBooking={false}
        onBook={vi.fn()}
        bookingError={null}
        onDismissBookingError={vi.fn()}
        trackEvent={trackEvent}
      />,
    );

    expect(screen.queryByRole('alert')).toBeNull();
  });
});

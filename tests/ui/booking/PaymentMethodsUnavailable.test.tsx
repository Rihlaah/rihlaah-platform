import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import CelebrityHolidaysHadjPayment from '@/components/booking/templates/CelebrityHolidaysHadjPayment';
import DemoTravelsPayment from '@/components/booking/templates-demo-travels/DemoTravelsPayment';

import { intlRenderers } from '../../stubs/intl-render';

import PaymentSection, {
  PaymentMethodsList,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

const { render } = intlRenderers();

// G28 U-10: a Mollie organization without a connection offers no online
// method; when nothing is left the payment block says so and Boeken stays off.
const NOTICE =
  'Online betalen is op dit moment niet mogelijk. Neem contact op met de reisorganisatie.';
const NO_METHODS = { ideal: false, bancontact: false, creditcard: false, cash: false };

const trackEvent = vi.fn().mockResolvedValue(undefined);

describe('payment block without any offered method', () => {
  it('shows the notice in the basic template', () => {
    render(
      <PaymentSection
        paymentProviders={NO_METHODS}
        paymentProvider=""
        setPaymentProvider={vi.fn()}
        termsAccepted
        setTermsAccepted={vi.fn()}
        isBooking={false}
        onBook={vi.fn()}
        trackEvent={trackEvent}
      />,
    );

    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Boeken' })).toBeDisabled();
  });

  it('shows no notice in the basic template while cash is offered', () => {
    render(
      <PaymentMethodsList
        paymentProviders={{ ...NO_METHODS, cash: true }}
        paymentProvider=""
        onSelect={vi.fn()}
      />,
    );

    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Contant betalen op kantoor/ })).toBeInTheDocument();
  });

  it('shows the notice in the CelebrityHolidaysHadj template', () => {
    render(
      <CelebrityHolidaysHadjPayment
        paymentProviders={NO_METHODS}
        paymentProvider=""
        setPaymentProvider={vi.fn()}
        setTermsAccepted={vi.fn()}
        isBooking={false}
        onBook={vi.fn()}
        trackEvent={trackEvent}
      />,
    );

    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Boeking plaatsen' })).toBeDisabled();
  });

  it('shows the notice in the Demo Travels template', () => {
    render(
      <DemoTravelsPayment
        paymentProviders={NO_METHODS}
        paymentProvider=""
        setPaymentProvider={vi.fn()}
        termsAccepted
        onTermsChange={vi.fn()}
        isBooking={false}
        onBook={vi.fn()}
        trackEvent={trackEvent}
      />,
    );

    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Boeken' })).toBeDisabled();
  });
});

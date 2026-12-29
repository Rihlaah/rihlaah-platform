import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import BasicCancelRetryForm from '@/components/booking/BasicCancelRetryForm';
import { listEnabledMethods } from '@/components/booking/templates/CelebrityHolidaysHadjPayment';

import { intlRenderers } from '../../stubs/intl-render';

import { PaymentMethodsList } from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

const { render } = intlRenderers();

// Stripe orgs get one generic "Online betalen" row: Stripe Checkout shows the
// methods enabled on the connected account, so no specific method is promised.
const ONLINE_ONLY = { online: true, cash: false };

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

describe('generic online payment option', () => {
  it('renders one Online betalen row in the basic template', () => {
    render(
      <PaymentMethodsList
        paymentProviders={ONLINE_ONLY}
        paymentProvider="online"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText('Online betalen')).toBeInTheDocument();
    expect(screen.queryByText('iDEAL')).not.toBeInTheDocument();
    expect(screen.queryByText('Bancontact')).not.toBeInTheDocument();
  });

  it('lists the online method in the celebrity-holidays-hajj template', () => {
    const methods = listEnabledMethods(ONLINE_ONLY);

    expect(methods.map((method) => method.value)).toEqual(['online']);
    expect(methods[0].label).toBe('Online betalen');
  });

  it('keeps the online provider selected in the retry form', () => {
    render(
      <BasicCancelRetryForm
        bookingId="bk-1"
        orgSlug="org"
        paymentProviders={ONLINE_ONLY}
        initialProvider="online"
        paymentMethod="full"
        amountDue={100}
        buttonColor={null}
      />,
    );

    expect(screen.getByText('Online betalen')).toBeInTheDocument();
  });
});

import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import StripeConnectSection from '@/components/organizer/StripeConnectSection';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { StripeConnectionState } from '@/lib/services/payment/online-payment-availability';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function renderSection(state: StripeConnectionState, overrides = {}) {
  render(
    <StripeConnectSection
      state={state}
      stripeAuthorizing={false}
      stripeConnecting={false}
      onConnectStripe={vi.fn()}
      {...overrides}
    />,
    { wrapper },
  );
}

describe('StripeConnectSection', () => {
  it('shows ready only when Stripe accepts charges', () => {
    renderSection('ready');

    expect(screen.getByText('Stripe Gekoppeld (Klaar voor boeking)')).toBeTruthy();
  });

  it('shows the unfinished state with a continue button for an incomplete onboarding', () => {
    renderSection('incomplete');

    expect(screen.getByText('Stripe-koppeling niet afgerond')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Verder met Stripe' })).toBeTruthy();
    expect(screen.queryByText('Stripe Gekoppeld (Klaar voor boeking)')).toBeNull();
  });

  it('offers the first connect for an organization without an account', () => {
    renderSection('not-connected');

    expect(screen.getByRole('button', { name: 'Koppel met Stripe' })).toBeTruthy();
  });

  it('does not claim ready while the status is still being checked', () => {
    renderSection('unknown');

    expect(screen.queryByText('Stripe Gekoppeld (Klaar voor boeking)')).toBeNull();
  });
});

import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import PaymentOnboardingBanner from '@/components/organizer/PaymentOnboardingBanner';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { StripeConnectionState } from '@/lib/services/payment/online-payment-availability';
import type { Organization } from '@/lib/types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const mocks = vi.hoisted(() => ({
  organization: undefined as Partial<Organization> | undefined,
  stripeState: 'unknown' as StripeConnectionState,
}));

vi.mock('@/hooks/queries/useOrganizations', () => ({
  useOrganization: () => ({ data: mocks.organization }),
}));

vi.mock('@/hooks/queries/useStripeConnectStatus', () => ({
  useStripeConnectStatus: () => mocks.stripeState,
}));

const STRIPE_BANNER = 'Je kunt nog geen online betalingen ontvangen. Rond je Stripe-koppeling af.';
const MOLLIE_BANNER = 'Je kunt nog geen online betalingen ontvangen. Rond je Mollie-koppeling af.';

const MOLLIE_NEEDS_DATA: Partial<Organization> = {
  id: 'org-1',
  payment_processor: 'mollie',
  mollie_organization_id: 'org_1',
  mollie_profile_id: 'pfl_1',
  mollie_onboarding_status: 'needs-data',
  mollie_can_receive_payments: false,
  mollie_methods: { ideal: 'activated' },
};

function renderBanner() {
  render(<PaymentOnboardingBanner organizationId="org-1" />, { wrapper });
}

describe('PaymentOnboardingBanner', () => {
  beforeEach(() => {
    mocks.organization = undefined;
    mocks.stripeState = 'unknown';
  });

  it('shows the Stripe banner for an incomplete Stripe onboarding', () => {
    mocks.organization = { id: 'org-1', payment_processor: 'stripe', stripe_account_id: 'acct_1' };
    mocks.stripeState = 'incomplete';
    renderBanner();

    expect(screen.getByRole('alert').textContent).toContain(STRIPE_BANNER);
    expect(screen.getByRole('link', { name: 'Naar Mijn organisatie' })).toBeTruthy();
  });

  it('shows no banner for a ready Stripe organization', () => {
    mocks.organization = { id: 'org-1', payment_processor: 'stripe', stripe_account_id: 'acct_1' };
    mocks.stripeState = 'ready';
    renderBanner();

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the Mollie banner while Mollie cannot receive payments', () => {
    mocks.organization = MOLLIE_NEEDS_DATA;
    renderBanner();

    const banner = screen.getByTestId('mollie-onboarding-banner');
    expect(banner.textContent).toContain(MOLLIE_BANNER);
    expect(screen.getByRole('link', { name: 'Naar Mijn organisatie' }).getAttribute('href')).toBe(
      '/dashboard/organisator/mijn-organisatie',
    );
  });

  it('shows no banner for a Mollie organization that can receive payments', () => {
    mocks.organization = {
      ...MOLLIE_NEEDS_DATA,
      mollie_onboarding_status: 'completed',
      mollie_can_receive_payments: true,
    };
    renderBanner();

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('never shows the Stripe banner for a Mollie organization', () => {
    mocks.organization = { ...MOLLIE_NEEDS_DATA, mollie_can_receive_payments: true };
    mocks.stripeState = 'incomplete';
    renderBanner();

    expect(screen.queryByText(STRIPE_BANNER)).toBeNull();
  });
});

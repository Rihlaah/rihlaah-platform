import { describe, expect, it } from 'vitest';

import {
  deriveStripeConnectionState,
  findOnlinePaymentProblem,
  isMollieOnboardingIncomplete,
  isOnlinePaymentAvailable,
  isStripeStatusStale,
} from '@/lib/services/payment/online-payment-availability';

const READY_STRIPE = { stripe_account_id: 'acct_1', stripe_charges_enabled: true };

describe('deriveStripeConnectionState', () => {
  it('has no account -> not-connected', () => {
    expect(deriveStripeConnectionState({ stripe_account_id: null })).toBe('not-connected');
  });

  it('has an account with charges disabled -> incomplete', () => {
    expect(
      deriveStripeConnectionState({ stripe_account_id: 'acct_1', stripe_charges_enabled: false }),
    ).toBe('incomplete');
  });

  it('has an account with charges enabled -> ready', () => {
    expect(deriveStripeConnectionState(READY_STRIPE)).toBe('ready');
  });

  it('has an account whose flags were never stored -> unknown', () => {
    expect(
      deriveStripeConnectionState({ stripe_account_id: 'acct_1', stripe_charges_enabled: null }),
    ).toBe('unknown');
  });
});

describe('isStripeStatusStale', () => {
  const now = new Date('2026-10-27T12:00:00Z');

  it('refreshes unknown and incomplete connections every time', () => {
    expect(isStripeStatusStale({ stripe_account_id: 'acct_1' }, now)).toBe(true);
    expect(
      isStripeStatusStale({ stripe_account_id: 'acct_1', stripe_charges_enabled: false }, now),
    ).toBe(true);
  });

  it('keeps a ready connection checked within the hour', () => {
    const fresh = { ...READY_STRIPE, stripe_capabilities_updated_at: '2026-10-27T11:30:00Z' };
    expect(isStripeStatusStale(fresh, now)).toBe(false);
  });

  it('refreshes a ready connection checked over an hour ago', () => {
    const old = { ...READY_STRIPE, stripe_capabilities_updated_at: '2026-10-27T10:30:00Z' };
    expect(isStripeStatusStale(old, now)).toBe(true);
  });

  it('never refreshes an organization without a Stripe account', () => {
    expect(isStripeStatusStale({ stripe_account_id: null }, now)).toBe(false);
  });
});

describe('isOnlinePaymentAvailable (the lenient refusal rule)', () => {
  it('is true for a Stripe organization with charges enabled', () => {
    expect(isOnlinePaymentAvailable({ payment_processor: 'stripe', ...READY_STRIPE })).toBe(true);
  });

  it('does not block a Stripe organization whose charges flag is not known yet (NULL)', () => {
    expect(
      isOnlinePaymentAvailable({
        payment_processor: 'stripe',
        stripe_account_id: 'acct_1',
        stripe_charges_enabled: null,
      }),
    ).toBe(true);
  });

  it('is false for a Stripe organization that Stripe reported as unable to charge', () => {
    expect(
      isOnlinePaymentAvailable({
        payment_processor: 'stripe',
        stripe_account_id: 'acct_1',
        stripe_charges_enabled: false,
      }),
    ).toBe(false);
  });

  it('is false for a Stripe organization without an account', () => {
    expect(isOnlinePaymentAvailable({ payment_processor: null })).toBe(false);
  });

  it('treats an organization without a processor as Stripe', () => {
    expect(isOnlinePaymentAvailable({ payment_processor: null, ...READY_STRIPE })).toBe(true);
  });
});

describe('findOnlinePaymentProblem for Mollie', () => {
  const CONNECTED = {
    payment_processor: 'mollie',
    mollie_profile_id: 'pfl_1',
    mollie_can_receive_payments: true,
    mollie_methods: { ideal: 'activated' },
  };
  const LIVE = { mollieTestMode: false };

  it('is ready when connected, able to receive payments and one checkout method is active', () => {
    expect(findOnlinePaymentProblem(CONNECTED, LIVE)).toBeNull();
  });

  it('needs the profile id, also in test mode', () => {
    const disconnected = { ...CONNECTED, mollie_profile_id: null };
    expect(findOnlinePaymentProblem(disconnected, { mollieTestMode: true })).toBe(
      'MOLLIE_NOT_CONNECTED',
    );
  });

  it('only requires the connection in test mode', () => {
    const notReady = { ...CONNECTED, mollie_can_receive_payments: false, mollie_methods: {} };
    expect(findOnlinePaymentProblem(notReady, { mollieTestMode: true })).toBeNull();
  });

  it('requires can-receive-payments and an activated method in live mode', () => {
    expect(
      findOnlinePaymentProblem({ ...CONNECTED, mollie_can_receive_payments: false }, LIVE),
    ).toBe('MOLLIE_CANNOT_RECEIVE_PAYMENTS');
    expect(
      findOnlinePaymentProblem({ ...CONNECTED, mollie_methods: { ideal: 'pending-review' } }, LIVE),
    ).toBe('MOLLIE_NO_ACTIVE_METHOD');
  });

  it('does not require mollie_organization_id (Mollie checkout does not use it)', () => {
    expect(isOnlinePaymentAvailable(CONNECTED, LIVE)).toBe(true);
  });

  it('checks the processor passed in, not the stored one, when given', () => {
    expect(findOnlinePaymentProblem(CONNECTED, { processor: 'stripe' })).toBe(
      'STRIPE_NOT_CONNECTED',
    );
  });
});

describe('isMollieOnboardingIncomplete', () => {
  const READY_MOLLIE = {
    payment_processor: 'mollie',
    mollie_profile_id: 'pfl_1',
    mollie_can_receive_payments: true,
    mollie_methods: { ideal: 'activated' },
  };

  it('is false for a Mollie account that can take live payments', () => {
    expect(isMollieOnboardingIncomplete(READY_MOLLIE)).toBe(false);
  });

  it('is true while Mollie cannot receive payments yet, also in test mode', () => {
    expect(
      isMollieOnboardingIncomplete({ ...READY_MOLLIE, mollie_can_receive_payments: false }),
    ).toBe(true);
  });

  it('is true when no checkout method is activated', () => {
    expect(isMollieOnboardingIncomplete({ ...READY_MOLLIE, mollie_methods: {} })).toBe(true);
  });

  it('is false while no Mollie account is connected, like Stripe not-connected', () => {
    expect(isMollieOnboardingIncomplete({ ...READY_MOLLIE, mollie_profile_id: null })).toBe(false);
  });

  it('is false for a Stripe organization', () => {
    expect(isMollieOnboardingIncomplete({ ...READY_MOLLIE, payment_processor: 'stripe' })).toBe(
      false,
    );
  });
});

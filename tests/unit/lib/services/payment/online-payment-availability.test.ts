import { describe, expect, it } from 'vitest';

import {
  deriveStripeConnectionState,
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

describe('isOnlinePaymentAvailable', () => {
  it('is true for a Stripe organization with charges enabled', () => {
    expect(isOnlinePaymentAvailable({ payment_processor: 'stripe', ...READY_STRIPE })).toBe(true);
  });

  it('is false for a Stripe organization that did not finish onboarding', () => {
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

  it('follows can-receive-payments for a connected Mollie organization', () => {
    const mollie = {
      payment_processor: 'mollie' as const,
      mollie_organization_id: 'org_1',
      mollie_profile_id: 'pfl_1',
    };
    expect(isOnlinePaymentAvailable({ ...mollie, mollie_can_receive_payments: true })).toBe(true);
    expect(isOnlinePaymentAvailable({ ...mollie, mollie_can_receive_payments: false })).toBe(false);
  });

  it('is false for a Mollie organization that is not connected', () => {
    expect(
      isOnlinePaymentAvailable({ payment_processor: 'mollie', mollie_can_receive_payments: true }),
    ).toBe(false);
  });
});

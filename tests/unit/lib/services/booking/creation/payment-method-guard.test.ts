import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { assertPaymentMethodOffered } from '@/lib/services/booking/creation/payment-method-guard';

import type { ProcessorOrganization } from '@/lib/services/payments/resolve-processor';

const STRIPE_CONNECTED: ProcessorOrganization = {
  payment_processor: 'stripe',
  stripe_account_id: 'acct_1',
};
const STRIPE_WITHOUT_ACCOUNT: ProcessorOrganization = {
  payment_processor: 'stripe',
  stripe_account_id: null,
};
const MOLLIE_CONNECTED: ProcessorOrganization = {
  payment_processor: 'mollie',
  mollie_profile_id: 'pfl_1',
  mollie_can_receive_payments: true,
  mollie_methods: { ideal: 'activated', creditcard: 'pending-review' },
};
const MOLLIE_NOT_CONNECTED: ProcessorOrganization = {
  payment_processor: 'mollie',
  mollie_profile_id: null,
};

function refusalOf(
  paymentProvider: string | undefined,
  organization: ProcessorOrganization | null,
  configuredProviders: Record<string, boolean> = { ideal: true, creditcard: true, cash: true },
): string | null {
  try {
    assertPaymentMethodOffered({ paymentProvider, configuredProviders, organization });
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'UNEXPECTED';
  }
}

beforeEach(() => {
  vi.stubEnv('MOLLIE_MODE', 'live');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('assertPaymentMethodOffered (card #297, #448)', () => {
  it('accepts the generic online option of a connected Stripe org', () => {
    expect(refusalOf('online', STRIPE_CONNECTED)).toBeNull();
  });

  it('accepts cash when cash is enabled, even without a connected processor', () => {
    expect(refusalOf('cash', STRIPE_WITHOUT_ACCOUNT)).toBeNull();
    expect(refusalOf('Contant betalen op kantoor', null)).toBeNull();
  });

  it('refuses an online method of a Stripe org without an account as not connected', () => {
    expect(refusalOf('online', STRIPE_WITHOUT_ACCOUNT)).toBe('PAYMENT_PROVIDER_NOT_CONNECTED');
  });

  it('refuses an online method of a Mollie org that is not connected', () => {
    expect(refusalOf('ideal', MOLLIE_NOT_CONNECTED)).toBe('PAYMENT_PROVIDER_NOT_CONNECTED');
  });

  it('accepts an activated Mollie method and refuses one Mollie has not activated', () => {
    expect(refusalOf('ideal', MOLLIE_CONNECTED)).toBeNull();
    expect(refusalOf('creditcard', MOLLIE_CONNECTED)).toBe('PAYMENT_METHOD_UNAVAILABLE');
  });

  it('refuses a method the trip does not offer', () => {
    expect(refusalOf('bancontact', MOLLIE_CONNECTED)).toBe('PAYMENT_METHOD_UNAVAILABLE');
    expect(refusalOf('cash', STRIPE_CONNECTED, { ideal: true })).toBe('PAYMENT_METHOD_UNAVAILABLE');
  });

  it('refuses a missing or unknown method', () => {
    expect(refusalOf(undefined, STRIPE_CONNECTED)).toBe('PAYMENT_METHOD_UNAVAILABLE');
    expect(refusalOf('paypal', STRIPE_CONNECTED)).toBe('PAYMENT_METHOD_UNAVAILABLE');
  });

  it('refuses a specific method a Stripe org only offers as generic online', () => {
    expect(refusalOf('ideal', STRIPE_CONNECTED)).toBe('PAYMENT_METHOD_UNAVAILABLE');
  });
});

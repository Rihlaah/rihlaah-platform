import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  resolveProcessorForOrganization,
  validateProcessorReady,
} from '@/lib/services/payments/resolve-processor';

import type { MollieNotReadyError } from '@/lib/services/payments/types';

const CONNECTED = {
  payment_processor: 'mollie',
  mollie_profile_id: 'pfl_1',
  mollie_can_receive_payments: true,
  mollie_methods: { ideal: 'activated' },
};

function readinessCode(organization: Record<string, unknown>): string | null {
  try {
    validateProcessorReady(organization, 'mollie');
    return null;
  } catch (error) {
    return (error as MollieNotReadyError).code;
  }
}

afterEach(() => {
  delete process.env.MOLLIE_MODE;
});

describe('resolveProcessorForOrganization', () => {
  it.each([
    [{ payment_processor: 'mollie' }, 'mollie'],
    [{ payment_processor: 'stripe' }, 'stripe'],
    [{ payment_processor: null }, 'stripe'],
    [{}, 'stripe'],
  ])('resolves %o to %s', (organization, processor) => {
    expect(resolveProcessorForOrganization(organization)).toBe(processor);
  });
});

describe('validateProcessorReady', () => {
  it('refuses a Stripe org without an account with PAYMENT_PROVIDER_NOT_CONNECTED', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => validateProcessorReady({ stripe_account_id: null }, 'stripe')).toThrow(
      expect.objectContaining({ code: 'PAYMENT_PROVIDER_NOT_CONNECTED' }),
    );
    expect(() => validateProcessorReady({ stripe_account_id: 'acct_1' }, 'stripe')).not.toThrow();
  });

  it('refuses a Stripe account that cannot take charges, but not an unknown flag', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const account = { stripe_account_id: 'acct_1' };
    expect(() =>
      validateProcessorReady({ ...account, stripe_charges_enabled: false }, 'stripe'),
    ).toThrow(expect.objectContaining({ code: 'PAYMENT_PROVIDER_NOT_CONNECTED' }));
    expect(() =>
      validateProcessorReady({ ...account, stripe_charges_enabled: null }, 'stripe'),
    ).not.toThrow();
    expect(() =>
      validateProcessorReady({ ...account, stripe_charges_enabled: true }, 'stripe'),
    ).not.toThrow();
  });

  it('rejects a Mollie org without a profile with the Dutch message', () => {
    expect(() => validateProcessorReady({ mollie_profile_id: null }, 'mollie')).toThrow(
      'Mollie is nog niet gekoppeld voor deze organisatie.',
    );
    expect(readinessCode({ mollie_profile_id: null })).toBe('MOLLIE_NOT_CONNECTED');
  });

  it('only requires the connection in test mode', () => {
    expect(readinessCode({ mollie_profile_id: 'pfl_1', mollie_methods: {} })).toBeNull();
  });

  it('requires mollie_can_receive_payments in live mode', () => {
    process.env.MOLLIE_MODE = 'live';
    expect(readinessCode({ ...CONNECTED, mollie_can_receive_payments: false })).toBe(
      'MOLLIE_CANNOT_RECEIVE_PAYMENTS',
    );
  });

  it('requires one activated checkout method in live mode', () => {
    process.env.MOLLIE_MODE = 'live';
    expect(
      readinessCode({
        ...CONNECTED,
        mollie_methods: { ideal: 'pending-review', creditcard: 'pending-review' },
      }),
    ).toBe('MOLLIE_NO_ACTIVE_METHOD');
    expect(readinessCode(CONNECTED)).toBeNull();
  });
});

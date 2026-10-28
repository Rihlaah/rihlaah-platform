import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  filterMethodsForProcessor,
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
  isOnlineEnabled,
} from '@/lib/utils/payment-provider-enablement';

// Card #270: these predicates decide both which radio rows the checkout and
// booking-failed pages render AND which providers the server-side
// payment-method endpoint accepts, so they must live in a plain module that
// is callable from a route handler (not inside a 'use client' component).
describe('payment provider enablement', () => {
  it('treats an empty config as nothing enabled', () => {
    expect(isIdealEnabled({})).toBe(false);
    expect(isBancontactEnabled({})).toBe(false);
    expect(isCreditCardEnabled({})).toBe(false);
    expect(isCashEnabled({})).toBe(false);
  });

  it('accepts every persisted synonym for iDEAL', () => {
    expect(isIdealEnabled({ ideal: true })).toBe(true);
    expect(isIdealEnabled({ IDEAL: true })).toBe(true);
    expect(isIdealEnabled({ ideal_payment: true })).toBe(true);
  });

  it('accepts every persisted synonym for Bancontact', () => {
    expect(isBancontactEnabled({ bancontact: true })).toBe(true);
    expect(isBancontactEnabled({ Bancontact: true })).toBe(true);
    expect(isBancontactEnabled({ bancontact_payment: true })).toBe(true);
  });

  it('accepts every persisted synonym for credit card', () => {
    expect(isCreditCardEnabled({ credit_card: true })).toBe(true);
    expect(isCreditCardEnabled({ credit_debit: true })).toBe(true);
    expect(isCreditCardEnabled({ 'credit-/debetkaarten_(eer)': true })).toBe(true);
    expect(isCreditCardEnabled({ creditcard: true })).toBe(true);
    expect(isCreditCardEnabled({ credit__debetkaarten__eer_: true })).toBe(true);
  });

  it('accepts every persisted synonym for cash', () => {
    expect(isCashEnabled({ cash: true })).toBe(true);
    expect(isCashEnabled({ contant_betaling: true })).toBe(true);
    expect(isCashEnabled({ contante_betaling: true })).toBe(true);
  });

  it('ignores explicitly disabled synonyms', () => {
    expect(isCashEnabled({ cash: false, contante_betaling: false })).toBe(false);
    expect(isIdealEnabled({ ideal: false, unrelated: true })).toBe(false);
  });
});

// Card #307: Mollie organizations only offer methods Mollie has activated.
describe('filterMethodsForProcessor', () => {
  const STRIPE_ACCOUNT = { stripe_account_id: 'acct_1', stripe_charges_enabled: true };

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const ALL_ENABLED = {
    ideal: true,
    bancontact: true,
    creditcard: true,
    credit_card: true,
    credit_debit: true,
    cash: true,
  };

  it('hides a pending-review credit card under every synonym for a Mollie org', () => {
    const filtered = filterMethodsForProcessor(ALL_ENABLED, {
      payment_processor: 'mollie',
      mollie_profile_id: 'pfl_main',
      mollie_methods: { ideal: 'activated', creditcard: 'pending-review' },
    });

    expect(filtered).toEqual({
      ideal: true,
      bancontact: true,
      creditcard: false,
      credit_card: false,
      credit_debit: false,
      'credit-/debetkaarten_(eer)': false,
      credit__debetkaarten__eer_: false,
      cash: true,
    });
    expect(isCreditCardEnabled(filtered!)).toBe(false);
    expect(isIdealEnabled(filtered!)).toBe(true);
  });

  it('leaves methods Mollie reports nothing about as configured', () => {
    const filtered = filterMethodsForProcessor(ALL_ENABLED, {
      payment_processor: 'mollie',
      mollie_profile_id: 'pfl_main',
      mollie_methods: { ideal: 'activated' },
    });

    expect(isBancontactEnabled(filtered!)).toBe(true);
    expect(isCreditCardEnabled(filtered!)).toBe(true);
  });

  // G28 U-10: after "Ontkoppelen" the profile id is cleared and
  // mollie_methods is {} -- no online method can be paid any more.
  it('offers no online method when the Mollie org is not connected', () => {
    const filtered = filterMethodsForProcessor(ALL_ENABLED, {
      payment_processor: 'mollie',
      mollie_profile_id: null,
      mollie_methods: { ideal: 'activated' },
    });

    expect(isIdealEnabled(filtered!)).toBe(false);
    expect(isBancontactEnabled(filtered!)).toBe(false);
    expect(isCreditCardEnabled(filtered!)).toBe(false);
    expect(isCashEnabled(filtered!)).toBe(true);
  });

  it('offers no online method in live mode when Mollie reports no activated method', () => {
    vi.stubEnv('MOLLIE_MODE', 'live');
    const filtered = filterMethodsForProcessor(ALL_ENABLED, {
      payment_processor: 'mollie',
      mollie_profile_id: 'pfl_main',
      mollie_methods: {},
    });

    expect(isIdealEnabled(filtered!)).toBe(false);
    expect(isBancontactEnabled(filtered!)).toBe(false);
    expect(isCreditCardEnabled(filtered!)).toBe(false);
    expect(isCashEnabled(filtered!)).toBe(true);
  });

  // Card #297: the same rule as checkout -- in test mode only the connection counts.
  it('keeps the configured methods in Mollie test mode without activated methods', () => {
    const filtered = filterMethodsForProcessor(ALL_ENABLED, {
      payment_processor: 'mollie',
      mollie_profile_id: 'pfl_main',
      mollie_methods: {},
    });

    expect(isIdealEnabled(filtered!)).toBe(true);
    expect(isCreditCardEnabled(filtered!)).toBe(true);
  });

  it('offers no online method in live mode when the Mollie account cannot receive payments', () => {
    vi.stubEnv('MOLLIE_MODE', 'live');
    const filtered = filterMethodsForProcessor(ALL_ENABLED, {
      payment_processor: 'mollie',
      mollie_profile_id: 'pfl_main',
      mollie_can_receive_payments: false,
      mollie_methods: { ideal: 'activated' },
    });

    expect(isIdealEnabled(filtered!)).toBe(false);
    expect(isCashEnabled(filtered!)).toBe(true);
  });

  it('never touches cash', () => {
    const filtered = filterMethodsForProcessor(
      { cash: true, contant_betaling: true },
      {
        payment_processor: 'mollie',
        mollie_profile_id: 'pfl_main',
        mollie_methods: { ideal: 'activated', cash: 'pending-review' },
      },
    );

    expect(isCashEnabled(filtered!)).toBe(true);
    expect(filtered).toEqual({ cash: true, contant_betaling: true });
  });

  it('collapses a Stripe org online methods into one generic online option', () => {
    const filtered = filterMethodsForProcessor(
      { ...ALL_ENABLED, cash: true },
      { payment_processor: 'stripe', ...STRIPE_ACCOUNT },
    );

    expect(isOnlineEnabled(filtered!)).toBe(true);
    expect(isIdealEnabled(filtered!)).toBe(false);
    expect(isBancontactEnabled(filtered!)).toBe(false);
    expect(isCreditCardEnabled(filtered!)).toBe(false);
    expect(isCashEnabled(filtered!)).toBe(true);
  });

  it('offers no online option to a Stripe org that configured no online method', () => {
    const filtered = filterMethodsForProcessor(
      { cash: true },
      { payment_processor: 'stripe', ...STRIPE_ACCOUNT },
    );

    expect(isOnlineEnabled(filtered!)).toBe(false);
    expect(isCashEnabled(filtered!)).toBe(true);
  });

  // Card #297: the page offers exactly what booking create accepts.
  it('offers no online option to a Stripe org without an account', () => {
    const filtered = filterMethodsForProcessor(ALL_ENABLED, { payment_processor: 'stripe' });

    expect(isOnlineEnabled(filtered!)).toBe(false);
    expect(isIdealEnabled(filtered!)).toBe(false);
    expect(isCashEnabled(filtered!)).toBe(true);
  });

  it('offers no online option to a Stripe org whose charges are disabled', () => {
    const filtered = filterMethodsForProcessor(ALL_ENABLED, {
      payment_processor: 'stripe',
      stripe_account_id: 'acct_1',
      stripe_charges_enabled: false,
    });

    expect(isOnlineEnabled(filtered!)).toBe(false);
  });

  it('keeps offering online to a Stripe org whose charges flag is not known yet', () => {
    const filtered = filterMethodsForProcessor(ALL_ENABLED, {
      payment_processor: 'stripe',
      stripe_account_id: 'acct_1',
      stripe_charges_enabled: null,
    });

    expect(isOnlineEnabled(filtered!)).toBe(true);
  });

  it('leaves the config untouched when the organization is unknown', () => {
    expect(filterMethodsForProcessor(ALL_ENABLED, null)).toBe(ALL_ENABLED);
  });

  it('passes null and undefined configs through', () => {
    const mollieOrg = { payment_processor: 'mollie', mollie_methods: { ideal: 'pending-review' } };
    expect(filterMethodsForProcessor(null, mollieOrg)).toBeNull();
    expect(filterMethodsForProcessor(undefined, mollieOrg)).toBeUndefined();
  });

  it('does not mutate the input config', () => {
    const providers = { ideal: true };
    filterMethodsForProcessor(providers, {
      payment_processor: 'mollie',
      mollie_methods: { ideal: 'pending-review' },
    });

    expect(providers).toEqual({ ideal: true });
  });
});

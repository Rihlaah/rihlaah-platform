import { describe, expect, it } from 'vitest';

import {
  countBookingsWithProvider,
  describeUnconfiguredProvider,
} from '@/lib/utils/payment-provider-stats';

const ONLINE_OR_IDEAL_COUNT = 3;

const bookings = [
  { payment_provider: 'online' },
  { payment_provider: 'Online' },
  { payment_provider: 'ideal' },
  { payment_provider: null },
];

describe('countBookingsWithProvider', () => {
  it('counts online bookings case-insensitively', () => {
    expect(countBookingsWithProvider(bookings, ['online'])).toBe(2);
  });

  it('matches any of the given keys and ignores bookings without a provider', () => {
    expect(countBookingsWithProvider(bookings, ['ideal', 'online'])).toBe(ONLINE_OR_IDEAL_COUNT);
    expect(countBookingsWithProvider(bookings, ['sofort'])).toBe(0);
  });
});

describe('describeUnconfiguredProvider', () => {
  it('labels a raw credit_card key in Dutch and matches its synonyms', () => {
    const described = describeUnconfiguredProvider('credit_card');
    expect(described.label).toBe('Creditcard');
    expect(
      countBookingsWithProvider(
        [{ payment_provider: 'creditcard' }, { payment_provider: 'credit_card' }],
        described.matchKeys,
      ),
    ).toBe(2);
  });

  it('never returns the raw key as a label for known methods', () => {
    expect(describeUnconfiguredProvider('sepa_debit').label).toBe('SEPA Direct Debit');
  });
});

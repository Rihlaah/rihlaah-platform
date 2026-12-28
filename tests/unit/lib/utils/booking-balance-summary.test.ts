import { describe, expect, it } from 'vitest';

import {
  buildFallbackBalance,
  canRegisterPayment,
  parseBookingBalance,
  resolveBookingBalance,
  summarizeBalance,
  summarizeBalanceOrUnpaid,
} from '@/lib/utils/booking-balance-summary';

const PARTLY_REFUNDED = {
  total_amount: 1000,
  received: 1000,
  refunded: 200,
  refund_pending: 50,
  net_paid: 750,
  balance: 250,
};

const IN_CREDIT = {
  ...PARTLY_REFUNDED,
  refunded: 0,
  refund_pending: 0,
  net_paid: 1100,
  balance: -100,
};

const FALLBACK_INPUT = {
  totalAmount: 1000,
  isCancelled: false,
  payments: [
    { amount: 400, stripe_status: 'paid' },
    { amount: '100.00', stripe_status: 'succeeded' },
    { amount: 999, stripe_status: 'pending' },
  ],
};

describe('summarizeBalance', () => {
  it('shows Totaal, Betaald = net_paid, Teruggestort = refunded + refund_pending, Openstaand', () => {
    expect(summarizeBalance(PARTLY_REFUNDED)).toEqual({
      total: 1000,
      paid: 750,
      refunded: 250,
      outstanding: 250,
      credit: 0,
    });
  });

  it('shows the absolute credit and no outstanding amount when balance < 0', () => {
    expect(summarizeBalance(IN_CREDIT)).toMatchObject({ outstanding: 0, credit: 100 });
  });

  it('has neither outstanding nor credit when settled', () => {
    expect(summarizeBalance({ ...PARTLY_REFUNDED, balance: 0 })).toMatchObject({
      outstanding: 0,
      credit: 0,
    });
  });
});

describe('canRegisterPayment', () => {
  it('is true only while balance > 0', () => {
    const oneCent = 0.01;
    expect(canRegisterPayment(oneCent)).toBe(true);
    expect(canRegisterPayment(0)).toBe(false);
    expect(canRegisterPayment(-oneCent)).toBe(false);
  });
});

describe('parseBookingBalance', () => {
  it('accepts an object, a one-row rpc array and numeric strings', () => {
    expect(parseBookingBalance(PARTLY_REFUNDED)).toEqual(PARTLY_REFUNDED);
    expect(parseBookingBalance([PARTLY_REFUNDED])).toEqual(PARTLY_REFUNDED);
    expect(parseBookingBalance({ ...PARTLY_REFUNDED, balance: '250.00' })?.balance).toBe(
      PARTLY_REFUNDED.balance,
    );
  });

  it.each([undefined, null, [], {}, { ...PARTLY_REFUNDED, balance: null }, 'x'])(
    'returns null for an incomplete balance (%j)',
    (raw) => {
      expect(parseBookingBalance(raw)).toBeNull();
    },
  );
});

describe('resolveBookingBalance fallback (backend without balance)', () => {
  it('prefers the backend balance when it is complete', () => {
    expect(resolveBookingBalance(IN_CREDIT, FALLBACK_INPUT)).toEqual(IN_CREDIT);
  });

  it('falls back to the paid rows when balance is absent, without crashing', () => {
    const balance = resolveBookingBalance(undefined, FALLBACK_INPUT);

    expect(balance).toMatchObject({ net_paid: 500, balance: 500 });
    expect(summarizeBalance(balance)).toMatchObject({ paid: 500, outstanding: 500, credit: 0 });
  });

  it('clamps the open amount at 0 and is 0 once cancelled', () => {
    expect(buildFallbackBalance({ ...FALLBACK_INPUT, totalAmount: 300 }).balance).toBe(0);
    expect(buildFallbackBalance({ ...FALLBACK_INPUT, isCancelled: true }).balance).toBe(0);
  });

  it('copes with an empty payment list', () => {
    expect(
      buildFallbackBalance({ totalAmount: 80, isCancelled: false, payments: [] }),
    ).toMatchObject({
      net_paid: 0,
      balance: 80,
    });
  });
});

describe('summarizeBalanceOrUnpaid', () => {
  it('reports nothing paid and the full total open when there is no balance', () => {
    expect(summarizeBalanceOrUnpaid(null, PARTLY_REFUNDED.total_amount)).toMatchObject({
      paid: 0,
      outstanding: PARTLY_REFUNDED.total_amount,
    });
  });
});

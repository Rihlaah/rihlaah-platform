import { describe, expect, it } from 'vitest';

import {
  calculateRefundAmount,
  calculateTotalPaid,
  getAvailableRefundActions,
  hasOnlinePayments,
  onlineProcessorOf,
  type PaymentRecord,
  resolveRefundAction,
  resolveTotalPaid,
  validatePartialRefund,
} from '@/lib/services/booking/cancel-refund-helpers';

const PAID_AMOUNT = 250;
const LEGACY_STRIPE_INTENT = 'pi_3Legacy';

function paymentRow(overrides: Partial<PaymentRecord> = {}): PaymentRecord {
  return { stripe_status: 'paid', payment_type: 'deposit', amount: 100, ...overrides };
}

const stripeRow = paymentRow({
  payment_processor: 'stripe',
  stripe_payment_intent_id: LEGACY_STRIPE_INTENT,
});
const mollieRow = paymentRow({ payment_processor: 'mollie', external_payment_id: 'tr_abc123' });
const legacyStripeRow = paymentRow({ stripe_payment_intent_id: LEGACY_STRIPE_INTENT });
const cashRow = paymentRow({ payment_processor: 'cash', stripe_payment_intent_id: 'cash_1' });

describe('onlineProcessorOf', () => {
  it('classifies a Stripe row by its processor column', () => {
    expect(onlineProcessorOf(stripeRow)).toBe('stripe');
  });

  it('classifies a Mollie row with an external payment id', () => {
    expect(onlineProcessorOf(mollieRow)).toBe('mollie');
  });

  it('falls back to the intent prefix for legacy rows without a processor', () => {
    expect(onlineProcessorOf(legacyStripeRow)).toBe('stripe');
  });

  it('treats cash rows as offline', () => {
    expect(onlineProcessorOf(cashRow)).toBeNull();
    expect(onlineProcessorOf(paymentRow())).toBeNull();
  });

  it('treats a Mollie row without an external payment id as offline', () => {
    expect(onlineProcessorOf(paymentRow({ payment_processor: 'mollie' }))).toBeNull();
  });
});

describe('hasOnlinePayments', () => {
  it('is true when any row was paid online', () => {
    expect(hasOnlinePayments([cashRow, mollieRow])).toBe(true);
    expect(hasOnlinePayments([legacyStripeRow])).toBe(true);
  });

  it('is false for cash-only or empty payment lists', () => {
    expect(hasOnlinePayments([cashRow])).toBe(false);
    expect(hasOnlinePayments([])).toBe(false);
  });
});

describe('calculateTotalPaid', () => {
  it('sums only paid, non-refund rows', () => {
    const payments = [
      paymentRow({ amount: 100 }),
      paymentRow({ amount: '50.5' }),
      paymentRow({ amount: 30, stripe_status: 'pending' }),
      paymentRow({ amount: 20, stripe_status: 'succeeded' }),
      paymentRow({ amount: 40, payment_type: 'refund' }),
    ];
    const paidNonRefundTotal = 150.5;
    expect(calculateTotalPaid(payments)).toBe(paidNonRefundTotal);
  });

  it('returns zero for no payments', () => {
    expect(calculateTotalPaid([])).toBe(0);
  });
});

describe('calculateRefundAmount', () => {
  it('maps each refund action to its amount', () => {
    const totalPaid = 200;
    const partialAmount = 75.25;
    expect(calculateRefundAmount('full_refund', totalPaid, '')).toBe(totalPaid);
    expect(calculateRefundAmount('partial_refund', totalPaid, String(partialAmount))).toBe(
      partialAmount,
    );
    expect(calculateRefundAmount('no_refund', totalPaid, '75')).toBe(0);
  });
});

describe('validatePartialRefund', () => {
  it('rejects an empty or non-positive amount', () => {
    const message = 'Voer een geldig bedrag in voor gedeeltelijke terugbetaling';
    expect(validatePartialRefund('', 100)).toBe(message);
    expect(validatePartialRefund('0', 100)).toBe(message);
  });

  it('rejects an amount above the total paid', () => {
    expect(validatePartialRefund('150', 100)).toBe(
      'Het terugbetalingsbedrag mag niet hoger zijn dan het betaalde bedrag (€100.00)',
    );
  });

  it('accepts an amount within the total paid', () => {
    expect(validatePartialRefund('100', 100)).toBeNull();
  });
});

describe('getAvailableRefundActions', () => {
  it('offers only no_refund when nothing was paid', () => {
    expect(getAvailableRefundActions(0)).toEqual(['no_refund']);
  });

  it('offers every option when something was paid', () => {
    expect(getAvailableRefundActions(PAID_AMOUNT)).toEqual([
      'full_refund',
      'partial_refund',
      'no_refund',
    ]);
  });
});

describe('resolveRefundAction', () => {
  it('forces no_refund when nothing was paid', () => {
    expect(resolveRefundAction('full_refund', 0)).toBe('no_refund');
  });

  it('keeps the chosen action when something was paid', () => {
    expect(resolveRefundAction('partial_refund', 100)).toBe('partial_refund');
  });
});

describe('resolveTotalPaid (booking_balance)', () => {
  const NET_PAID = 350;
  const ROW_AMOUNT = 120;
  const balance = {
    total_amount: 500,
    received: 500,
    refunded: 100,
    refund_pending: 50,
    net_paid: NET_PAID,
    balance: 150,
  };

  it('uses net_paid, so earlier refunds are not refunded twice', () => {
    expect(resolveTotalPaid(balance, [paymentRow({ amount: 500 })])).toBe(NET_PAID);
  });

  it('never offers a negative amount for a booking in credit', () => {
    expect(resolveTotalPaid({ ...balance, net_paid: -5 }, [])).toBe(0);
  });

  it('falls back to the paid rows when the backend sends no balance', () => {
    expect(resolveTotalPaid(undefined, [paymentRow({ amount: ROW_AMOUNT })])).toBe(ROW_AMOUNT);
  });
});

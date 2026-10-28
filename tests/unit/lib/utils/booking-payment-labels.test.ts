import { describe, expect, it } from 'vitest';

import {
  getBookingPaymentStatusLabel,
  getPaymentTypeLabel,
} from '@/lib/utils/booking-payment-labels';

describe('getPaymentTypeLabel', () => {
  it.each([
    ['deposit', 'Aanbetaling'],
    ['remainder', 'Restbetaling'],
    ['full', 'Volledig'],
    ['refund', 'Terugbetaling'],
    ['other', 'Onbekend'],
  ])('maps %s to %s', (paymentType, expected) => {
    expect(getPaymentTypeLabel(paymentType)).toBe(expected);
  });
});

describe('getBookingPaymentStatusLabel', () => {
  it.each([
    ['unpaid', 'Niet betaald'],
    ['awaiting_payment', 'Niet betaald'],
    ['deposit_paid', 'Aanbetaald'],
    ['paid', 'Betaald'],
    ['failed', 'Mislukt'],
    ['partially_refunded', 'Deels terugbetaald'],
    ['refunded', 'Terugbetaald'],
    ['mystery', 'Onbekend'],
  ])('maps %s to %s without payment rows', (status, expected) => {
    expect(getBookingPaymentStatusLabel(status, [])).toBe(expected);
  });

  const paid = {
    payment_type: 'full',
    amount: 3000,
    stripe_status: 'paid',
    external_refund_status: null,
  };

  it('shows Deels terugbetaald when refunded total is below paid total', () => {
    const refund = {
      payment_type: 'refund',
      amount: 250,
      stripe_status: 'refunded',
      external_refund_status: null,
    };
    expect(getBookingPaymentStatusLabel('refunded', [paid, refund])).toBe('Deels terugbetaald');
  });

  it('shows Terugbetaald when refunded total equals paid total', () => {
    const refund = {
      payment_type: 'refund',
      amount: -3000,
      stripe_status: 'refunded',
      external_refund_status: 'refunded',
    };
    expect(getBookingPaymentStatusLabel('refunded', [paid, refund])).toBe('Terugbetaald');
  });

  it('ignores failed refund rows when comparing totals', () => {
    const failed = {
      payment_type: 'refund',
      amount: 3000,
      stripe_status: 'failed',
      external_refund_status: 'failed',
    };
    const partial = {
      payment_type: 'refund',
      amount: 250,
      stripe_status: 'refunded',
      external_refund_status: null,
    };
    expect(getBookingPaymentStatusLabel('refunded', [paid, failed, partial])).toBe(
      'Deels terugbetaald',
    );
  });
});

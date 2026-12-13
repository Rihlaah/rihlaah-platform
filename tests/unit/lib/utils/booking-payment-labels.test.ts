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
    ['deposit_paid', 'Deels betaald'],
    ['overpaid', 'Tegoed'],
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

  it('shows Terugbetaald when refunded total is below paid total (kept amount = cancellation costs)', () => {
    const refund = {
      payment_type: 'refund',
      amount: 250,
      stripe_status: 'refunded',
      external_refund_status: null,
    };
    expect(getBookingPaymentStatusLabel('refunded', [paid, refund])).toBe('Terugbetaald');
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

  it('keeps Deels terugbetaald only for an explicit partially_refunded status', () => {
    expect(getBookingPaymentStatusLabel('partially_refunded', [paid])).toBe('Deels terugbetaald');
  });
});

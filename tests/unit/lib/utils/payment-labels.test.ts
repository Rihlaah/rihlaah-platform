import { describe, expect, it } from 'vitest';

import {
  bookingRowPaymentStatusLabel,
  bookingStatusLabel,
  entityStatusLabel,
  getBookingPaymentStatusLabel,
  paymentMethodLabel,
  paymentStatusLabel,
  supportLevelLabel,
} from '@/lib/utils/payment-labels';

describe('paymentMethodLabel', () => {
  it('maps the stored values to Dutch', () => {
    expect(paymentMethodLabel('link')).toBe('Betaallink');
    expect(paymentMethodLabel('payment_link')).toBe('Betaallink');
    expect(paymentMethodLabel('imported')).toBe('Geïmporteerd');
    expect(paymentMethodLabel('Online')).toBe('Online');
    expect(paymentMethodLabel('bank_transfer')).toBe('Overschrijving');
  });

  it('never returns the raw value', () => {
    expect(paymentMethodLabel('whatever')).toBe('Onbekend');
    expect(paymentMethodLabel(null)).toBe('Onbekend');
  });
});

describe('paymentStatusLabel', () => {
  it('maps payment statuses', () => {
    expect(paymentStatusLabel('refund_pending')).toBe('Terugbetaling aangevraagd');
    expect(paymentStatusLabel('refunded')).toBe('Terugbetaald');
    expect(paymentStatusLabel('initiated')).toBe('Gestart');
    expect(paymentStatusLabel('x')).toBe('Onbekend');
  });
});

describe('entityStatusLabel and supportLevelLabel', () => {
  it('maps organization statuses and support levels', () => {
    expect(entityStatusLabel('active')).toBe('Actief');
    expect(entityStatusLabel('trial')).toBe('Proefperiode');
    expect(supportLevelLabel('email_support')).toBe('E-mail');
    expect(supportLevelLabel('none')).toBe('Geen');
  });
});

describe('booking list status labels', () => {
  it.each([
    ['unpaid', 'Niet betaald'],
    ['awaiting_payment', 'Niet betaald'],
    ['deposit_paid', 'Deels betaald'],
    ['overpaid', 'Tegoed'],
    ['paid', 'Betaald'],
    ['failed', 'Mislukt'],
    ['partially_refunded', 'Deels terugbetaald'],
    ['refunded', 'Terugbetaald'],
    ['refund_pending', 'Terugbetaling aangevraagd'],
  ])('maps payment status %s to %s', (value, label) => {
    expect(bookingRowPaymentStatusLabel(value)).toBe(label);
  });

  it.each([
    ['pending', 'In behandeling'],
    ['confirmed', 'Bevestigd'],
    ['cancelled', 'Geannuleerd'],
  ])('maps booking status %s to %s', (value, label) => {
    expect(bookingStatusLabel(value)).toBe(label);
  });

  it('labels every status the detail page labels the same way', () => {
    const statuses = ['unpaid', 'paid', 'failed', 'refunded', 'refund_pending', 'pending'];
    for (const status of statuses) {
      expect(bookingRowPaymentStatusLabel(status)).toBe(getBookingPaymentStatusLabel(status, []));
    }
  });

  it('reads Terugbetaald on list and detail for a refunded booking with a kept amount', () => {
    const payments = [
      { payment_type: 'full', amount: 3150, stripe_status: 'paid' },
      { payment_type: 'refund', amount: -3000, stripe_status: 'refunded' },
    ];
    expect(bookingRowPaymentStatusLabel('refunded')).toBe('Terugbetaald');
    expect(getBookingPaymentStatusLabel('refunded', payments)).toBe('Terugbetaald');
  });

  it('never leaks an unknown raw value', () => {
    expect(bookingRowPaymentStatusLabel('mystery')).toBe('Onbekend');
    expect(bookingStatusLabel('mystery')).toBe('Onbekend');
  });
});

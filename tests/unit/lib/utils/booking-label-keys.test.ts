import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import {
  bookingRowPaymentStatusKey,
  bookingStatusKey,
  paymentMethodKey,
  paymentStatusKey,
  paymentTypeKey,
} from '@/lib/utils/booking-label-keys';
import {
  bookingRowPaymentStatusLabel,
  bookingStatusLabel,
  getPaymentTypeLabel,
  paymentMethodLabel,
  paymentStatusLabel,
} from '@/lib/utils/payment-labels';

// Card #703: the Dutch words in the catalog are those of the label helpers.

const translate = dutchText('bookings');

const STATUSES = [
  'pending',
  'initiated',
  'requires_action',
  'queued',
  'paid',
  'succeeded',
  'failed',
  'expired',
  'refund_pending',
  'refunded',
  'cancelled',
  'canceled',
  'unpaid',
  'awaiting_payment',
  'deposit_paid',
  'overpaid',
  'partially_refunded',
  'confirmed',
  'Paid ',
  'bogus',
  null,
];
const METHODS = [
  'cash',
  'contant',
  'bank_transfer',
  'ideal',
  'card',
  'creditcard',
  'credit_card',
  'bancontact',
  'link',
  'payment_link',
  'online',
  'stripe',
  'mollie',
  'imported',
  'other',
  'bogus',
  null,
];

describe('booking label keys', () => {
  it.each(STATUSES)('payment status %s', (value) => {
    expect(translate(paymentStatusKey(value))).toBe(paymentStatusLabel(value));
  });

  it.each(STATUSES)('booking status %s', (value) => {
    expect(translate(bookingStatusKey(value))).toBe(bookingStatusLabel(value));
  });

  it.each(STATUSES)('booking row payment status %s', (value) => {
    expect(translate(bookingRowPaymentStatusKey(value))).toBe(bookingRowPaymentStatusLabel(value));
  });

  it.each(METHODS)('payment method %s', (value) => {
    expect(translate(paymentMethodKey(value))).toBe(paymentMethodLabel(value));
  });

  it.each(['deposit', 'remainder', 'full', 'refund', 'bogus'])('payment type %s', (value) => {
    expect(translate(paymentTypeKey(value))).toBe(getPaymentTypeLabel(value));
  });
});

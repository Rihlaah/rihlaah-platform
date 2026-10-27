import { describe, expect, it } from 'vitest';

import { paymentMethodLabel, paymentStatusLabel } from '@/lib/utils/payment-labels';

describe('payment labels (DECISIONS §B)', () => {
  it('labels payment methods in Dutch', () => {
    expect(paymentMethodLabel('cash')).toBe('Contant');
    expect(paymentMethodLabel('payment_link')).toBe('Betaallink');
    expect(paymentMethodLabel('IDEAL')).toBe('iDEAL');
  });

  it('labels payment statuses in Dutch', () => {
    expect(paymentStatusLabel('refund_pending')).toBe('Terugbetaling aangevraagd');
  });

  it('never shows a raw unknown value', () => {
    expect(paymentMethodLabel('weird_method')).toBe('Onbekend');
    expect(paymentStatusLabel(null)).toBe('Onbekend');
  });
});

import { describe, expect, it } from 'vitest';

import { formatPaymentMethod } from '@/emails/PaymentReceiptEmail';

describe('PaymentReceiptEmail formatPaymentMethod', () => {
  it('labels methods through the shared Dutch label map', () => {
    expect(formatPaymentMethod('online')).toBe('Online');
    expect(formatPaymentMethod('ideal')).toBe('iDEAL');
    expect(formatPaymentMethod('credit_card')).toBe('Creditcard');
    expect(formatPaymentMethod('cash')).toBe('Contant');
  });

  it('prints a payment link as Betaallink', () => {
    expect(formatPaymentMethod('payment_link')).toBe('Betaallink');
  });
});

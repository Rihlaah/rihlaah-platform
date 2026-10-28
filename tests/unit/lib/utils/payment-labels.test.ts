import { describe, expect, it } from 'vitest';

import {
  entityStatusLabel,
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

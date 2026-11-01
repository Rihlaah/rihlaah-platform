import { describe, expect, it } from 'vitest';

import {
  PAYMENT_STATUS_FILTER_OPTIONS,
  toPaymentStatusQuery,
} from '@/lib/utils/payment-status-filter';

describe('payment status filter', () => {
  it('offers all statuses plus the Dutch booking payment statuses', () => {
    expect(PAYMENT_STATUS_FILTER_OPTIONS).toEqual([
      { value: 'all', label: 'Alle betaalstatussen' },
      { value: 'unpaid', label: 'Niet betaald' },
      { value: 'deposit_paid', label: 'Aanbetaald' },
      { value: 'paid', label: 'Betaald' },
      { value: 'failed', label: 'Mislukt' },
      { value: 'refund_pending', label: 'Terugbetaling aangevraagd' },
      { value: 'refunded', label: 'Terugbetaald' },
    ]);
  });

  it('sends no status for "all" or unknown values', () => {
    expect(toPaymentStatusQuery('all')).toBeUndefined();
    expect(toPaymentStatusQuery('evil')).toBeUndefined();
    expect(toPaymentStatusQuery('')).toBeUndefined();
  });

  it('passes a known status through', () => {
    expect(toPaymentStatusQuery('refund_pending')).toBe('refund_pending');
    expect(toPaymentStatusQuery('refunded')).toBe('refunded');
  });
});

import { describe, expect, it } from 'vitest';

import {
  refundMethodLabel,
  refundRowsOf,
  refundStatusInfo,
  settledPaymentsOf,
} from '@/lib/booking-refund/refund-status';
import { getPaymentStatusBadge } from '@/lib/utils/payment-status-label';

import type { RefundPaymentRow } from '@/lib/booking-refund/refund-types';

// Card #648 §5 and test plan C3: the label of every refund status.

const row = (overrides: Partial<RefundPaymentRow>): RefundPaymentRow => ({
  id: 'r1',
  payment_type: 'refund',
  amount: -50,
  payment_provider: 'stripe',
  stripe_status: 'succeeded',
  created_at: '2026-11-30T10:00:00Z',
  ...overrides,
});

describe('refundStatusInfo', () => {
  it.each([
    ['succeeded', 'Terugbetaald', false],
    ['paid', 'Terugbetaald', false],
    ['initiated', 'In behandeling', false],
    ['pending', 'In behandeling', false],
    ['requires_action', 'In behandeling', false],
    ['queued', 'Wacht op saldo bij Mollie', false],
    ['failed', 'Mislukt', true],
    ['canceled', 'Mislukt', true],
  ])('%s -> %s (retry %s)', (status, label, canRetry) => {
    expect(refundStatusInfo(status)).toMatchObject({ label, canRetry });
  });

  it('knows nothing about other statuses', () => {
    expect(refundStatusInfo('expired')).toBeNull();
    expect(refundStatusInfo(null)).toBeNull();
  });
});

describe('refundMethodLabel', () => {
  it('names cash and the online processors', () => {
    expect(refundMethodLabel(row({ payment_provider: 'cash' }))).toBe('Contant');
    expect(refundMethodLabel(row({ payment_provider: 'stripe' }))).toBe('Online (Stripe)');
    expect(refundMethodLabel(row({ payment_provider: 'mollie' }))).toBe('Online (Mollie)');
    expect(refundMethodLabel(row({ payment_provider: 'link', payment_processor: 'mollie' }))).toBe(
      'Online (Mollie)',
    );
    expect(refundMethodLabel(row({ payment_provider: 'link' }))).toBe('Online');
  });
});

describe('row selection', () => {
  const payments = [
    row({ id: 'p1', payment_type: 'full', amount: 100, stripe_status: 'paid' }),
    row({ id: 'p2', payment_type: 'full', amount: 100, stripe_status: 'failed' }),
    row({ id: 'r-old', created_at: '2026-11-01T10:00:00Z' }),
    row({ id: 'r-new' }),
  ];

  it('lists refunds newest first and only settled originals', () => {
    expect(refundRowsOf(payments).map((item) => item.id)).toEqual(['r-new', 'r-old']);
    expect(settledPaymentsOf(payments).map((item) => item.id)).toEqual(['p1']);
  });
});

describe('payments table badge', () => {
  it('shows a queued refund as waiting for Mollie balance', () => {
    const badge = getPaymentStatusBadge({
      payment_type: 'refund',
      stripe_status: 'queued',
      stripe_payment_intent_id: null,
    });
    expect(badge.label).toBe('Wacht op saldo bij Mollie');
  });
});

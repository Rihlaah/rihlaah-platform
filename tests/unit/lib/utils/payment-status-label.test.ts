import { describe, expect, it } from 'vitest';

import { getPaymentStatusBadge, getTransactionId } from '@/lib/utils/payment-status-label';

const baseRow = {
  payment_type: 'full',
  stripe_status: null,
  external_status: null,
  external_refund_status: null,
  external_payment_id: null,
  external_refund_id: null,
  stripe_payment_intent_id: null,
};

describe('getPaymentStatusBadge', () => {
  it.each([
    ['paid', 'Betaald', 'green'],
    ['succeeded', 'Betaald', 'green'],
    ['initiated', 'In behandeling', 'amber'],
    ['pending', 'In behandeling', 'amber'],
    ['failed', 'Mislukt', 'red'],
  ])('maps stripe_status %s to %s', (stripeStatus, label, tone) => {
    expect(getPaymentStatusBadge({ ...baseRow, stripe_status: stripeStatus })).toEqual({
      label,
      tone,
    });
  });

  it('refines a failed Mollie row by raw external status', () => {
    const expired = { ...baseRow, stripe_status: 'failed', external_status: 'expired' };
    const canceled = { ...baseRow, stripe_status: 'failed', external_status: 'canceled' };
    expect(getPaymentStatusBadge(expired)).toEqual({ label: 'Verlopen', tone: 'gray' });
    expect(getPaymentStatusBadge(canceled)).toEqual({ label: 'Geannuleerd', tone: 'gray' });
  });

  it('labels an expired row Verlopen, and Gesloten when closed by Rihlaah', () => {
    const expired = { ...baseRow, stripe_status: 'expired' };
    expect(getPaymentStatusBadge(expired)).toEqual({ label: 'Verlopen', tone: 'gray' });
    const closed = { ...expired, external_status: 'closed_by_rihlaah' };
    expect(getPaymentStatusBadge(closed)).toEqual({ label: 'Gesloten', tone: 'gray' });
  });

  it('treats an open Mollie status as in progress', () => {
    const row = { ...baseRow, stripe_status: 'initiated', external_status: 'open' };
    expect(getPaymentStatusBadge(row).label).toBe('In behandeling');
  });

  it('labels refund rows by refund status', () => {
    const refund = { ...baseRow, payment_type: 'refund', stripe_status: 'refunded' };
    expect(getPaymentStatusBadge({ ...refund, external_refund_status: 'refunded' })).toEqual({
      label: 'Terugbetaald',
      tone: 'green',
    });
    expect(getPaymentStatusBadge({ ...refund, external_refund_status: 'pending' })).toEqual({
      label: 'Terugbetaling',
      tone: 'amber',
    });
    expect(getPaymentStatusBadge({ ...refund, external_refund_status: 'failed' }).label).toBe(
      'Mislukt',
    );
  });

  it('shows a refund without a processor status as refunded', () => {
    const refund = { ...baseRow, payment_type: 'refund', stripe_status: 'refunded' };
    expect(getPaymentStatusBadge(refund).label).toBe('Terugbetaald');
  });

  it('falls back to a neutral dash badge for unknown or missing status', () => {
    expect(getPaymentStatusBadge(baseRow)).toEqual({ label: '-', tone: 'gray' });
  });
});

describe('getTransactionId', () => {
  it('prefers the Mollie payment id', () => {
    const row = { ...baseRow, external_payment_id: 'tr_1', stripe_payment_intent_id: 'pi_1' };
    expect(getTransactionId(row)).toBe('tr_1');
  });

  it('uses the Mollie refund id for refund rows', () => {
    const row = { ...baseRow, payment_type: 'refund', external_refund_id: 're_1' };
    expect(getTransactionId(row)).toBe('re_1');
  });

  it('falls back to the Stripe id, then a dash', () => {
    expect(getTransactionId({ ...baseRow, stripe_payment_intent_id: 'pi_1' })).toBe('pi_1');
    expect(getTransactionId(baseRow)).toBe('-');
  });
});

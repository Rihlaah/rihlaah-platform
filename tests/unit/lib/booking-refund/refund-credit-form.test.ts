/* eslint-disable no-magic-numbers -- test-plan amounts are the fixtures */
import { describe, expect, it } from 'vitest';

import {
  amountLeftToSplit,
  buildRefundCreditRequest,
  canConfirmRefund,
  INVALID_AMOUNT_TEXT,
  ONLINE_EXCEEDS_REFUNDABLE_TEXT,
  parseAmountCents,
  refundCreditProblem,
  retryRefundForm,
} from '@/lib/booking-refund/refund-credit-form';

import type { RefundCreditForm } from '@/lib/booking-refund/refund-credit-form';

// Card #648 and test plan B4 / D1: credit 200 with max online 2.000, credit 1.200 with max 0.

const form = (online: string, cash = '', retained = ''): RefundCreditForm => ({
  online,
  cash,
  retained,
});
const B4 = { credit: 200, maxOnline: 2000 };
const D1 = { credit: 1200, maxOnline: 0 };

describe('parseAmountCents', () => {
  it('reads comma and dot decimals, at most two', () => {
    expect(parseAmountCents('')).toBe(0);
    expect(parseAmountCents('150')).toBe(15000);
    expect(parseAmountCents('12,5')).toBe(1250);
    expect(parseAmountCents('12.34')).toBe(1234);
    expect(parseAmountCents('12.345')).toBeNull();
    expect(parseAmountCents('-5')).toBeNull();
    expect(parseAmountCents('abc')).toBeNull();
  });
});

describe('refundCreditProblem', () => {
  it('B4: 250 online is refused with the exact-total message', () => {
    const problem = refundCreditProblem(form('250'), B4);
    expect(problem).toMatch(/^Het totaal moet precies €\s200,00 zijn$/);
    expect(canConfirmRefund(form('250'), B4)).toBe(false);
  });

  it('B4: 150 online + 50 cash is fine', () => {
    expect(refundCreditProblem(form('150', '50'), B4)).toBeNull();
    expect(canConfirmRefund(form('150', '50'), B4)).toBe(true);
  });

  it('accepts a retained part that completes the credit', () => {
    expect(canConfirmRefund(form('100', '', '100'), B4)).toBe(true);
    expect(amountLeftToSplit(form('100', '', '50'), 200)).toBe(50);
  });

  it('D1: online above the maximum gets the only-cash message', () => {
    expect(refundCreditProblem(form('100', '1100'), D1)).toBe(ONLINE_EXCEEDS_REFUNDABLE_TEXT);
    expect(refundCreditProblem(form('', '1200'), D1)).toBeNull();
  });

  it('does not cap online when the maximum is unknown', () => {
    expect(refundCreditProblem(form('200'), { credit: 200, maxOnline: null })).toBeNull();
  });

  it('refuses unreadable amounts', () => {
    expect(refundCreditProblem(form('1.234'), B4)).toBe(INVALID_AMOUNT_TEXT);
    expect(amountLeftToSplit(form('x'), 200)).toBeNull();
  });
});

describe('buildRefundCreditRequest', () => {
  it('builds the edge function body in euros', () => {
    const base = { booking_id: 'b1', organization_id: 'o1' };
    expect(buildRefundCreditRequest(form('150', '50,00'), base, 'req-1')).toEqual({
      booking_id: 'b1',
      organization_id: 'o1',
      online_amount: 150,
      cash_amount: 50,
      retained_amount: 0,
      request_id: 'req-1',
    });
    expect(buildRefundCreditRequest(form('x'), base, 'req-1')).toBeNull();
  });
});

describe('retryRefundForm', () => {
  it('prefills the failed amount online, capped at the credit', () => {
    expect(retryRefundForm(-150, 200)).toEqual(form('150'));
    expect(retryRefundForm(-150, 80.5)).toEqual(form('80.50'));
  });
});

/* eslint-disable no-magic-numbers -- HTTP statuses and amounts are the fixtures */
import { describe, expect, it } from 'vitest';

import { classifyApplyResponse } from '@/lib/booking-amendment/amendment-apply-outcome';
import {
  AMENDMENT_IN_PROGRESS_TEXT,
  PRICE_CHANGED_TEXT,
  VERSION_CONFLICT_TEXT,
} from '@/lib/booking-amendment/amendment-copy';

describe('classifyApplyResponse', () => {
  it('reads the booking-amend success body', () => {
    expect(
      classifyApplyResponse(200, {
        success: true,
        booking: {
          id: 'b-1',
          booking_number: 'A-1',
          total_amount: 5240,
          version: 3,
          trip_id: 't-1',
        },
        balance: 4295,
        payment_status: 'deposit_paid',
        invoice_id: 'inv-1',
        credit_note_id: null,
        refund: { online_refunded: 100, cash_refunded: 20, retained: 5, refunds_pending: true },
        payment_link: { url: 'https://pay', amount: 4295 },
        completion_link_sent: true,
        mail_sent: true,
      }),
    ).toEqual({
      kind: 'success',
      result: {
        newTotal: 5240,
        balance: 4295,
        paymentStatus: 'deposit_paid',
        refund: { onlineRefunded: 100, cashRefunded: 20, retained: 5, refundsPending: true },
        mailSent: true,
        paymentLinkSent: true,
        paymentLinkAmount: 4295,
        completionLinkSent: true,
      },
    });
  });

  it('reads null refund and payment_link as absent', () => {
    const outcome = classifyApplyResponse(200, {
      success: true,
      booking: { total_amount: 100 },
      balance: -50,
      refund: null,
      payment_link: null,
    });
    expect(outcome).toMatchObject({
      kind: 'success',
      result: { refund: null, balance: -50, paymentLinkSent: false, paymentLinkAmount: null },
    });
  });

  it('PRICE_CHANGED (409) asks for a new review', () => {
    const body = { code: 'PRICE_CHANGED', error: 'x', new_total: 5300 };
    expect(classifyApplyResponse(409, body)).toEqual({
      kind: 'price_changed',
      message: PRICE_CHANGED_TEXT,
      newTotal: 5300,
    });
  });

  it.each(['VERSION_MISMATCH', 'BOOKING_VERSION_CONFLICT'])('%s reloads the booking', (code) => {
    expect(classifyApplyResponse(409, { code, error: 'x' })).toEqual({
      kind: 'version_conflict',
      message: VERSION_CONFLICT_TEXT,
    });
  });

  it('AMENDMENT_INVALID carries the preview errors', () => {
    const errors = [{ code: 'DISCOUNT_EXPIRED' }];
    expect(
      classifyApplyResponse(422, { code: 'AMENDMENT_INVALID', error: 'Niet geldig', errors }),
    ).toEqual({ kind: 'invalid', message: 'Niet geldig', errors });
  });

  it('502 shows the server text (the change may have been applied)', () => {
    const error = 'De wijziging kon niet worden bevestigd. Controleer de boeking.';
    expect(classifyApplyResponse(502, { error })).toEqual({ kind: 'unreachable', message: error });
  });

  it('other refusals show the server text, known codes their own Dutch text', () => {
    expect(
      classifyApplyResponse(422, { code: 'RETAINED_EXCEEDS_CREDIT', error: 'Te veel' }),
    ).toEqual({ kind: 'refused', message: 'Te veel', code: 'RETAINED_EXCEEDS_CREDIT' });
    expect(classifyApplyResponse(409, { code: 'AMENDMENT_IN_PROGRESS', error: 'busy' })).toEqual({
      kind: 'refused',
      message: AMENDMENT_IN_PROGRESS_TEXT,
      code: 'AMENDMENT_IN_PROGRESS',
    });
  });
});

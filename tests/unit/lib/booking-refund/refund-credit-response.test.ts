import { describe, expect, it } from 'vitest';

import { ONLINE_EXCEEDS_REFUNDABLE_TEXT } from '@/lib/booking-refund/refund-credit-form';
import {
  classifyRefundResponse,
  GENERIC_REFUND_ERROR,
} from '@/lib/booking-refund/refund-credit-response';

const ok = { ok: true, status: 200 };
const refused = { ok: false, status: 409 };

describe('classifyRefundResponse', () => {
  it('reads a success answer', () => {
    const outcome = classifyRefundResponse(ok, {
      success: true,
      online_refunded: 150,
      cash_refunded: 50,
      retained: 0,
      refunds_pending: true,
      invoice_id: null,
      credit_note_id: 'cn-1',
    });
    expect(outcome).toEqual({
      kind: 'success',
      result: {
        online_refunded: 150,
        cash_refunded: 50,
        retained: 0,
        refunds_pending: true,
        invoice_id: null,
        credit_note_id: 'cn-1',
      },
    });
  });

  it('keeps the server text of a refusal', () => {
    expect(
      classifyRefundResponse(refused, { code: 'NOTHING_TO_REFUND', error: 'Er is geen tegoed.' }),
    ).toEqual({
      kind: 'refused',
      code: 'NOTHING_TO_REFUND',
      message: 'Er is geen tegoed.',
      refundableOnline: null,
    });
  });

  it('shows the card text for ONLINE_EXCEEDS_REFUNDABLE', () => {
    const outcome = classifyRefundResponse(refused, {
      code: 'ONLINE_EXCEEDS_REFUNDABLE',
      error: 'x',
    });
    expect(outcome).toMatchObject({ kind: 'refused', message: ONLINE_EXCEEDS_REFUNDABLE_TEXT });
  });

  it('reads refundable_online from an ONLINE_EXCEEDS_REFUNDABLE refusal only', () => {
    const exceeds = { code: 'ONLINE_EXCEEDS_REFUNDABLE', error: 'x', refundable_online: 150 };
    expect(classifyRefundResponse(refused, exceeds)).toMatchObject({ refundableOnline: 150 });
    const other = { code: 'AMOUNTS_MUST_EQUAL_CREDIT', error: 'x', credit: 200 };
    expect(classifyRefundResponse(refused, other)).toMatchObject({ refundableOnline: null });
  });

  it('only a boolean true counts as refunds_pending', () => {
    const body = { success: true, online_refunded: 1, refunds_pending: 2 };
    expect(classifyRefundResponse({ ok: true, status: 200 }, body)).toMatchObject({
      result: { refunds_pending: false },
    });
  });

  it('REFUND_PARTIALLY_FAILED carries what succeeded', () => {
    const outcome = classifyRefundResponse(
      { ok: false, status: 502 },
      {
        code: 'REFUND_PARTIALLY_FAILED',
        error: 'Deels mislukt.',
        online_refunded: 100,
        cash_refunded: 0,
        retained: 0,
      },
    );
    expect(outcome).toMatchObject({
      kind: 'partial',
      message: 'Deels mislukt.',
      result: { online_refunded: 100, refunds_pending: false },
    });
  });

  it('treats an empty server error as unreachable and an empty client error as generic', () => {
    expect(classifyRefundResponse({ ok: false, status: 502 }, null)).toEqual({
      kind: 'unreachable',
    });
    expect(classifyRefundResponse({ ok: false, status: 400 }, null)).toEqual({
      kind: 'refused',
      code: null,
      message: GENERIC_REFUND_ERROR,
      refundableOnline: null,
    });
  });
});

import { describe, expect, it } from 'vitest';

import { refusalFromRpcMessage } from '@/lib/services/booking/creation/booking-rpc-refusals';

const CONTEXT = { undiscountedTotalCents: 150000, discountCode: 'ZOMER10' };

describe('refusalFromRpcMessage (card #297, #447/#449)', () => {
  it.each([
    ['DISCOUNT_NOT_FOUND', 'DISCOUNT_INVALID'],
    ['DISCOUNT_INACTIVE', 'DISCOUNT_INVALID'],
    ['DISCOUNT_INVALID', 'DISCOUNT_INVALID'],
    ['DISCOUNT_EXPIRED', 'DISCOUNT_EXPIRED'],
    ['DISCOUNT_LIMIT_REACHED', 'DISCOUNT_EXHAUSTED'],
    ['DISCOUNT_EXHAUSTED', 'DISCOUNT_EXHAUSTED'],
  ])('maps %s to %s with the undiscounted total', (message, code) => {
    const refusal = refusalFromRpcMessage(message, CONTEXT);

    expect(refusal?.code).toBe(code);
    expect(refusal?.extra).toEqual({ new_total_cents: 150000, discount_code: 'ZOMER10' });
  });

  it('passes a known backend code through unchanged', () => {
    expect(refusalFromRpcMessage('TRIP_SOLD_OUT', CONTEXT)?.code).toBe('TRIP_SOLD_OUT');
  });

  it('passes the whole-booking refusal of the database through (card #811)', () => {
    const refusal = refusalFromRpcMessage('HOTEL_UPGRADE_WHOLE_BOOKING', CONTEXT);

    expect(refusal?.code).toBe('HOTEL_UPGRADE_WHOLE_BOOKING');
  });

  it('maps the database departed-trip guard to TRIP_NOT_BOOKABLE (card #563)', () => {
    const refusal = refusalFromRpcMessage('TRIP_DEPARTED: trip abc has departed', CONTEXT);

    expect(refusal?.code).toBe('TRIP_NOT_BOOKABLE');
  });

  it('maps the database Hajj-trip guard to TRIP_NOT_BOOKABLE (card #766)', () => {
    const refusal = refusalFromRpcMessage('HAJJ_TRIP_NOT_BOOKABLE', CONTEXT);

    expect(refusal?.code).toBe('TRIP_NOT_BOOKABLE');
  });

  it('leaves an unknown or detailed message to the internal error path', () => {
    expect(refusalFromRpcMessage('ROOM_PLACES_MISMATCH: room x', CONTEXT)).toBeNull();
    expect(refusalFromRpcMessage('duplicate key value', CONTEXT)).toBeNull();
    expect(refusalFromRpcMessage(undefined, CONTEXT)).toBeNull();
  });
});

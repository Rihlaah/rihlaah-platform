import { describe, expect, it } from 'vitest';

import { amendmentRequestSchema } from '@/lib/services/booking/amendment/amendment-request.schema';

import { newAdult, uuid } from './amendment-fixtures';

describe('amendmentRequestSchema', () => {
  it('fills defaults for an empty change set', () => {
    expect(amendmentRequestSchema.parse({ expected_version: 3 })).toEqual({
      expected_version: 3,
      add: [],
      remove: [],
      replace: [],
      room_changes: [],
      extras_changes: [],
      discount: { action: 'keep' },
    });
  });

  it('accepts genders male | female only (B14)', () => {
    const add = newAdult('n1', ['Ilyas', 'Bakkali']);
    expect(amendmentRequestSchema.safeParse({ expected_version: 1, add: [add] }).success).toBe(
      true,
    );
    const wrong = { ...add, gender: 'M' };
    expect(amendmentRequestSchema.safeParse({ expected_version: 1, add: [wrong] }).success).toBe(
      false,
    );
  });

  it('requires a code for apply and replace', () => {
    const body = { expected_version: 1, discount: { action: 'apply' } };
    expect(amendmentRequestSchema.safeParse(body).success).toBe(false);
  });

  it('requires exactly one person reference on a room change', () => {
    const both = { booking_pilgrim_id: uuid(1), client_ref: 'n1', room_type_count_id: uuid(2) };
    const none = { room_type_count_id: uuid(2) };
    expect(
      amendmentRequestSchema.safeParse({ expected_version: 1, room_changes: [both] }).success,
    ).toBe(false);
    expect(
      amendmentRequestSchema.safeParse({ expected_version: 1, room_changes: [none] }).success,
    ).toBe(false);
  });

  it('does not take any price from the client', () => {
    const parsed = amendmentRequestSchema.parse({
      expected_version: 1,
      room_changes: [{ client_ref: 'n1', room_type_count_id: uuid(2), unit_price_per_person: 1 }],
    });
    expect(parsed.room_changes[0]).not.toHaveProperty('unit_price_per_person');
  });

  it('accepts the apply-only fields (B19 credit_choice)', () => {
    const parsed = amendmentRequestSchema.parse({
      expected_version: 1,
      expected_total: 3150,
      credit_choice: { type: 'partial', online_amount: 2000 },
      send_payment_link: true,
    });
    expect(parsed.credit_choice).toEqual({
      type: 'partial',
      online_amount: 2000,
      cash_amount: 0,
      retained_amount: 0,
    });
  });
});

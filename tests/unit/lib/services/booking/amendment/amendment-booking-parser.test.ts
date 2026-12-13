/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { describe, expect, it } from 'vitest';

import {
  parsePersonExtras,
  toAmendmentBooking,
} from '@/lib/services/booking/amendment/amendment-booking-parser';

import { PERSON_TYPES, tripOffer, uuid } from './amendment-fixtures';

describe('toAmendmentBooking', () => {
  const row = {
    id: uuid(4),
    organization_id: uuid(3),
    trip_id: uuid(1),
    version: 7,
    total_amount: '3150.00',
    deposit_amount: '945',
    discount_amount: null,
    room_selection: [
      {
        room_type_count_id: uuid(13),
        room_type_label: '2-persoonskamer',
        quantity: 2,
        unit_price_per_person: '1500',
      },
    ],
    extras_selection: [
      { extra_code: 'BAGGAGE23', name: 'Extra bagage', unit_price: 75, quantity: 2 },
    ],
    person_types_snapshot: null,
  };

  it('reads a booking from before tickets 7/11 (no snapshot, no fees column)', () => {
    const parsed = toAmendmentBooking({
      booking: row,
      persons: [],
      personExtras: [],
      currentTrip: tripOffer('T1'),
      discountCode: null,
      assignedPilgrimIds: [],
    });
    expect(parsed).toMatchObject({
      totalAmount: 3150,
      depositAmount: 945,
      discountAmount: 0,
      discountSnapshot: null,
      amendmentFeesAmount: 0,
      personTypes: PERSON_TYPES,
    });
    expect(parsed.roomSelection[0]).toMatchObject({
      room_type: '2-persoonskamer',
      occupancy: 2,
      unit_price_per_person: 1500,
    });
    expect(parsed.extrasSelection[0]).toMatchObject({ price_type: 'per_person', total_price: 0 });
  });

  it('reads the discount code from the snapshot first', () => {
    const parsed = toAmendmentBooking({
      booking: {
        ...row,
        discount_snapshot: {
          code: 'PP50',
          discount_type: 'fixed',
          discount_scope: 'per_pax',
          value: 50,
        },
        amendment_fees_amount: '90',
      },
      persons: [],
      personExtras: [],
      currentTrip: tripOffer('T1'),
      discountCode: 'OTHER',
      assignedPilgrimIds: [],
    });
    expect(parsed.discountCode).toBe('PP50');
    expect(parsed.amendmentFeesAmount).toBe(90);
  });

  it('treats a missing or NULL per-person unit_price as unknown (B16)', () => {
    expect(
      parsePersonExtras([
        { booking_pilgrim_id: uuid(1), extra_code: 'X', quantity: 1 },
        { booking_pilgrim_id: uuid(2), extra_code: 'X', quantity: 2, unit_price: null },
        { booking_pilgrim_id: uuid(3), extra_code: 'X', quantity: 1, unit_price: '90' },
      ]).map((extra) => extra.unit_price),
    ).toEqual([null, null, 90]);
  });
});

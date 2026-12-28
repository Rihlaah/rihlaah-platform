/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { describe, expect, it } from 'vitest';

import { settleDiscountDecision } from '@/lib/services/booking/amendment/amendment-discount';
import {
  amendmentNewTotal,
  priceAmendment,
} from '@/lib/services/booking/amendment/amendment-pricer';

import { booking, changes, IDS, newAdult, person, room, tripOffer } from './amendment-fixtures';

const main = person(1, ['Yassin', 'Bakkali'], {
  type: 'main',
  email: 'rihlaah+wa01@gmail.com',
  preferred_roomtype: '2-persoonskamer',
});
const second = person(2, ['Samira', 'Bakkali'], { preferred_roomtype: '2-persoonskamer' });
const base = booking({
  totalAmount: 3000,
  roomSelection: [room(IDS.t1.two, '2-persoonskamer', 2, 1500)],
  persons: [main, second],
});

function errorCodes(body: Record<string, unknown>, options = {}) {
  return priceAmendment(base, changes(body, options)).errors.map((issue) => issue.code);
}

describe('priceAmendment — validation errors', () => {
  it('ROOM_TYPE_REQUIRED for an added person without a room type', () => {
    const pricing = priceAmendment(base, changes({ add: [newAdult('n1', ['Ilyas', 'Bakkali'])] }));
    expect(pricing.errors).toContainEqual({
      code: 'ROOM_TYPE_REQUIRED',
      persons: ['Ilyas Bakkali'],
    });
  });

  it('ROOM_TYPE_NOT_IN_TRIP for a room type of another trip', () => {
    expect(
      errorCodes({
        room_changes: [{ booking_pilgrim_id: second.id, room_type_count_id: IDS.t2.one }],
      }),
    ).toContain('ROOM_TYPE_NOT_IN_TRIP');
  });

  it('ROOM_PLACES_MISMATCH when a person without a room place gets a room', () => {
    const baby = { ...newAdult('n1', ['Sara', 'Haddou']), person_type_label: 'Baby' };
    expect(
      errorCodes({
        add: [baby],
        room_changes: [{ client_ref: 'n1', room_type_count_id: IDS.t1.one }],
      }),
    ).toContain('ROOM_PLACES_MISMATCH');
  });

  it('NO_CHANGES when nothing changes', () => {
    expect(errorCodes({})).toEqual(['NO_CHANGES']);
    expect(
      errorCodes({
        room_changes: [{ booking_pilgrim_id: main.id, room_type_count_id: IDS.t1.two }],
      }),
    ).toEqual(['NO_CHANGES']);
  });

  it('MAIN_BOOKER_REQUIRED when the main booker is removed without a new one', () => {
    expect(errorCodes({ remove: [{ booking_pilgrim_id: main.id }] })).toContain(
      'MAIN_BOOKER_REQUIRED',
    );
  });

  it('MAIN_BOOKER_EMAIL_REQUIRED when the new main booker has no email', () => {
    expect(
      errorCodes({ remove: [{ booking_pilgrim_id: main.id }], main_booker: second.id }),
    ).toEqual(['MAIN_BOOKER_EMAIL_REQUIRED']);
  });

  it('accepts a replaced main booker with email (C2), priced unchanged', () => {
    const pricing = priceAmendment(
      base,
      changes({
        replace: [
          {
            booking_pilgrim_id: main.id,
            first_name: 'Karim',
            last_name: 'Ouazzani',
            gender: 'male',
            date_of_birth: '1979-12-11',
            email: 'rihlaah+wc02@gmail.com',
          },
        ],
        main_booker: main.id,
      }),
    );
    expect(pricing.errors).toEqual([]);
    expect(amendmentNewTotal(pricing)).toBe(3000);
  });

  it('PERSON_NOT_IN_BOOKING and PERSON_TYPE_UNKNOWN for bad references', () => {
    const stranger = { ...newAdult('n1', ['X', 'Y']), person_type_label: 'Alien' };
    const codes = errorCodes({
      remove: [{ booking_pilgrim_id: IDS.trip2 }],
      add: [stranger],
      room_changes: [{ client_ref: 'n1', room_type_count_id: IDS.t1.one }],
      main_booker: main.id,
    });
    expect(codes).toContain('PERSON_NOT_IN_BOOKING');
    expect(codes).toContain('PERSON_TYPE_UNKNOWN');
  });

  it('maps a refused code from fn_apply_discount_code to the preview errors', () => {
    const pending = priceAmendment(
      base,
      changes({ discount: { action: 'replace', code: 'VERLOPEN' } }),
    );
    const settled = settleDiscountDecision(pending, {
      status: 'refused',
      refusal: 'DISCOUNT_EXPIRED',
    });
    expect(settled.errors).toEqual([{ code: 'DISCOUNT_EXPIRED' }]);
    expect(settled.discount.amount).toBe(0);
  });
});

describe('priceAmendment — discount on a trip change', () => {
  const withCode = booking({
    ...base,
    discountAmount: 100,
    discountCode: 'PP50',
    discountSnapshot: {
      code: 'PP50',
      discount_type: 'fixed',
      discount_scope: 'per_pax',
      value: 50,
    },
  });
  const moveToT2 = {
    trip_change: { to_trip_id: IDS.trip2 },
    room_changes: [
      { booking_pilgrim_id: main.id, room_type_count_id: IDS.t2.two },
      { booking_pilgrim_id: second.id, room_type_count_id: IDS.t2.two },
    ],
  };

  it('keeps the snapshot discount when the code also applies to the new trip', () => {
    const pricing = priceAmendment(withCode, changes(moveToT2, { targetTrip: tripOffer('T2') }));
    expect(pricing.discount.amount).toBe(100);
    expect(amendmentNewTotal(pricing)).toBe(3100);
  });

  it('drops it with DISCOUNT_REMOVED_NEW_TRIP otherwise', () => {
    const pricing = priceAmendment(
      withCode,
      changes(moveToT2, { targetTrip: tripOffer('T2'), discountAppliesToTargetTrip: false }),
    );
    expect(pricing.discount.amount).toBe(0);
    expect(pricing.warnings).toContainEqual({ code: 'DISCOUNT_REMOVED_NEW_TRIP' });
    expect(amendmentNewTotal(pricing)).toBe(3200);
  });
});

describe('priceAmendment — existing amendment fees (D1)', () => {
  it('adds amendment_fees_amount to the new total', () => {
    const withFees = booking({ ...base, amendmentFeesAmount: 90, totalAmount: 3090 });
    const pricing = priceAmendment(
      withFees,
      changes({
        room_changes: [{ booking_pilgrim_id: second.id, room_type_count_id: IDS.t1.one }],
      }),
    );
    expect(amendmentNewTotal(pricing)).toBe(1500 + 2000 + 90);
  });
});

describe('priceAmendment — person-type price rules', () => {
  it('keeps snapshot rules for existing persons and uses current rules for new ones', () => {
    const snapshotTypes = [
      { name: 'Volwassenen', active: true, price_rule: { kind: 'none' as const }, room_places: 1 },
      {
        name: 'Kinderen',
        active: true,
        price_rule: { kind: 'fixed' as const, amount: 500 },
        room_places: 0,
      },
    ];
    const currentTypes = [
      snapshotTypes[0],
      { ...snapshotTypes[1], price_rule: { kind: 'fixed' as const, amount: 700 } },
    ];
    const child = person(3, ['Adam', 'Bakkali'], { person_type_label: 'Kinderen' });
    const withChild = booking({
      ...base,
      persons: [main, second, child],
      personTypes: snapshotTypes,
    });
    const pricing = priceAmendment(
      withChild,
      changes(
        { add: [{ ...newAdult('n1', ['Noor', 'Bakkali']), person_type_label: 'Kinderen' }] },
        { currentTrip: { ...tripOffer('T1'), personTypes: currentTypes } },
      ),
    );
    expect(pricing.errors).toEqual([]);
    expect(pricing.amounts.personsAmount).toBe(1200);
    expect(amendmentNewTotal(pricing)).toBe(4200);
  });
});

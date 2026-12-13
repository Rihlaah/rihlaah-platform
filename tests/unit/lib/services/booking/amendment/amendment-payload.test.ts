/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { describe, expect, it } from 'vitest';

import {
  AmendmentNotPriceableError,
  type AmendmentRpcPayload,
  buildAmendmentPayload,
} from '@/lib/services/booking/amendment/amendment-payload';
import { priceAmendment } from '@/lib/services/booking/amendment/amendment-pricer';

import {
  BAGGAGE,
  booking,
  changes,
  extraLine,
  IDS,
  newAdult,
  person,
  personExtra,
  room,
  tripOffer,
  uuid,
} from './amendment-fixtures';

// Card #642 §1 input contract + B16 (unit_price per person-extra) + B18 (retained_amount).
const CONTRACT_KEYS = [
  'actor_auth_user_id',
  'add',
  'amendment_id',
  'amounts',
  'booking_id',
  'discount',
  'expected_version',
  'extras_changes',
  'extras_selection',
  'main_booker',
  'remove',
  'replace',
  'retained_amount',
  'room_changes',
  'room_selection',
  'travelers_selection',
  'trip_change',
];

const yassin = person(1, ['Yassin', 'Bakkali'], {
  type: 'main',
  email: 'rihlaah+wa01@gmail.com',
  preferred_roomtype: '2-persoonskamer',
});
const samira = person(2, ['Samira', 'Bakkali'], { preferred_roomtype: '2-persoonskamer' });
const bookingA = booking({
  totalAmount: 3150,
  depositAmount: 945,
  roomSelection: [room(IDS.t1.two, '2-persoonskamer', 2, 1500)],
  extrasSelection: [extraLine(BAGGAGE, 2, 75)],
  persons: [yassin, samira],
  personExtras: [personExtra(yassin.id, 1), personExtra(samira.id, 1)],
});
const ids = { amendmentId: uuid(900), actorAuthUserId: uuid(901) };

/** Σ extras_selection quantity per code = Σ every per-person / booking-level assignment. */
function assertExtrasConsistent(payload: AmendmentRpcPayload): void {
  const booked = new Map<string, number>();
  for (const line of payload.extras_selection) {
    booked.set(line.extra_code, (booked.get(line.extra_code) ?? 0) + line.quantity);
  }
  const assigned = new Map<string, number>();
  const entries = [...payload.extras_changes, ...payload.add.flatMap((add) => add.extras)];
  for (const entry of entries) {
    assigned.set(entry.extra_code, (assigned.get(entry.extra_code) ?? 0) + entry.quantity);
  }
  expect(Object.fromEntries(assigned)).toEqual(Object.fromEntries(booked));
}

describe('buildAmendmentPayload — card #642 contract (A1 + A3 in one request)', () => {
  const pricing = priceAmendment(
    bookingA,
    changes({
      add: [newAdult('n1', ['Ilyas', 'Bakkali'], 'rihlaah+wa02@gmail.com')],
      replace: [
        {
          booking_pilgrim_id: samira.id,
          first_name: 'Nadia',
          last_name: 'El Idrissi',
          gender: 'female',
          date_of_birth: '1990-06-14',
          email: 'rihlaah+wa03@gmail.com',
        },
      ],
      room_changes: [{ client_ref: 'n1', room_type_count_id: IDS.t1.one }],
      extras_changes: [{ client_ref: 'n1', extra_code: BAGGAGE, quantity: 1 }],
    }),
  );
  const payload = buildAmendmentPayload(pricing, {
    ...ids,
    retainedAmount: 0,
    authUserIds: { n1: uuid(700), [samira.id]: uuid(701) },
  });

  it('carries exactly the contract fields', () => {
    expect(Object.keys(payload).sort()).toEqual(CONTRACT_KEYS);
    expect(payload).toMatchObject({
      amendment_id: uuid(900),
      booking_id: IDS.booking,
      expected_version: 7,
      actor_auth_user_id: uuid(901),
      trip_change: null,
      main_booker: null,
      retained_amount: 0,
      discount: { action: 'keep', code: null },
    });
  });

  it('describes the added person with room, price, extras and login', () => {
    expect(payload.add).toEqual([
      {
        client_ref: 'n1',
        first_name: 'Ilyas',
        last_name: 'Bakkali',
        gender: 'male',
        date_of_birth: '2001-01-20',
        person_type_label: 'Volwassenen',
        email: 'rihlaah+wa02@gmail.com',
        auth_user_id: uuid(700),
        room_type_count_id: IDS.t1.one,
        unit_price_per_person: 2000,
        extras: [{ extra_code: BAGGAGE, quantity: 1, unit_price: 90 }],
      },
    ]);
  });

  it('describes the replacement on the same booking_pilgrim row', () => {
    expect(payload.replace).toEqual([
      {
        booking_pilgrim_id: samira.id,
        first_name: 'Nadia',
        last_name: 'El Idrissi',
        gender: 'female',
        date_of_birth: '1990-06-14',
        email: 'rihlaah+wa03@gmail.com',
        auth_user_id: uuid(701),
      },
    ]);
    expect(payload.remove).toEqual([]);
    expect(payload.room_changes).toEqual([]);
  });

  it('sets the final extras of every existing person with its unit price', () => {
    expect(payload.extras_changes).toEqual([
      { booking_pilgrim_id: yassin.id, extra_code: BAGGAGE, quantity: 1, unit_price: 75 },
      { booking_pilgrim_id: samira.id, extra_code: BAGGAGE, quantity: 1, unit_price: 75 },
    ]);
    assertExtrasConsistent(payload);
  });

  it('carries amounts, selections and travelers', () => {
    expect(payload.amounts).toEqual({
      rooms_amount: 5000,
      persons_amount: 0,
      persons_discount_amount: 0,
      extras_amount: 240,
      discount_amount: 0,
      total_amount: 5240,
    });
    expect(payload.room_selection).toEqual([
      room(IDS.t1.two, '2-persoonskamer', 2, 1500),
      room(IDS.t1.one, '1-persoonskamer', 1, 2000),
    ]);
    expect(payload.travelers_selection).toEqual({ Volwassenen: 3 });
  });
});

describe('buildAmendmentPayload — trip change and booking-level extras', () => {
  const transferLine = extraLine('TRANSFER', 1, 100, 'per_booking');
  const withTransfer = booking({
    ...bookingA,
    extrasSelection: [extraLine(BAGGAGE, 2, 75), transferLine],
  });
  const pricing = priceAmendment(
    withTransfer,
    changes(
      {
        trip_change: { to_trip_id: IDS.trip2 },
        room_changes: [
          { booking_pilgrim_id: yassin.id, room_type_count_id: IDS.t2.one },
          { booking_pilgrim_id: samira.id, room_type_count_id: IDS.t2.one },
        ],
      },
      { targetTrip: tripOffer('T2', { extras: [tripOffer('T2').extras[0]] }) },
    ),
  );
  const payload = buildAmendmentPayload(pricing, { ...ids, retainedAmount: 0, authUserIds: {} });

  it('sends trip_change and a room change for every person with a room place', () => {
    expect(payload.trip_change).toEqual({ to_trip_id: IDS.trip2 });
    expect(payload.room_changes).toEqual([
      {
        booking_pilgrim_id: yassin.id,
        room_type_count_id: IDS.t2.one,
        unit_price_per_person: 2000,
      },
      {
        booking_pilgrim_id: samira.id,
        room_type_count_id: IDS.t2.one,
        unit_price_per_person: 2000,
      },
    ]);
  });

  it('reprices extras at the new trip and drops codes it does not offer', () => {
    expect(pricing.warnings).toContainEqual({
      code: 'EXTRAS_NOT_IN_NEW_TRIP',
      extras: ['Luchthaventransfer'],
    });
    expect(payload.extras_selection).toEqual([{ ...extraLine(BAGGAGE, 2, 90), total_price: 180 }]);
    expect(payload.amounts.total_amount).toBe(4180);
    assertExtrasConsistent(payload);
  });
});

describe('buildAmendmentPayload — booking-level pool and reassigned extras', () => {
  it('emits unassigned quantity as booking_pilgrim_id null', () => {
    const unassigned = booking({ ...bookingA, personExtras: [] });
    const pricing = priceAmendment(
      unassigned,
      changes({ extras_changes: [{ extra_code: BAGGAGE, quantity: 3 }] }),
    );
    const payload = buildAmendmentPayload(pricing, { ...ids, retainedAmount: 0, authUserIds: {} });
    expect(payload.extras_changes).toEqual([
      { booking_pilgrim_id: null, extra_code: BAGGAGE, quantity: 2, unit_price: 75 },
      { booking_pilgrim_id: null, extra_code: BAGGAGE, quantity: 1, unit_price: 90 },
    ]);
    expect(payload.amounts.extras_amount).toBe(240);
    assertExtrasConsistent(payload);
  });

  it('moves a removed person’s extras to reassign_to at their own price', () => {
    const pricing = priceAmendment(
      bookingA,
      changes({
        remove: [{ booking_pilgrim_id: samira.id, extras: 'reassign', reassign_to: yassin.id }],
      }),
    );
    const payload = buildAmendmentPayload(pricing, { ...ids, retainedAmount: 0, authUserIds: {} });
    expect(payload.remove).toEqual([
      { booking_pilgrim_id: samira.id, extras: 'reassign', reassign_to: yassin.id },
    ]);
    expect(payload.extras_changes).toEqual([
      { booking_pilgrim_id: yassin.id, extra_code: BAGGAGE, quantity: 2, unit_price: 75 },
    ]);
    expect(payload.amounts.total_amount).toBe(1650);
    expect(pricing.warnings.map((warning) => warning.code)).toEqual([
      'EXTRAS_OF_REMOVED_PERSON',
      'EXTRAS_EXCEED_PERSONS',
    ]);
    assertExtrasConsistent(payload);
  });

  it('blends a person’s unit price when quantity is added at the current price', () => {
    const pricing = priceAmendment(
      bookingA,
      changes({
        extras_changes: [{ booking_pilgrim_id: yassin.id, extra_code: BAGGAGE, quantity: 2 }],
      }),
    );
    const payload = buildAmendmentPayload(pricing, { ...ids, retainedAmount: 0, authUserIds: {} });
    expect(payload.extras_selection.map((line) => [line.quantity, line.unit_price])).toEqual([
      [2, 75],
      [1, 90],
    ]);
    expect(payload.extras_changes[0]).toEqual({
      booking_pilgrim_id: yassin.id,
      extra_code: BAGGAGE,
      quantity: 2,
      unit_price: 82.5,
    });
    expect(payload.amounts.extras_amount).toBe(240);
    assertExtrasConsistent(payload);
  });

  it('sets 0 for a code a person no longer holds', () => {
    const pricing = priceAmendment(
      bookingA,
      changes({
        extras_changes: [{ booking_pilgrim_id: samira.id, extra_code: BAGGAGE, quantity: 0 }],
      }),
    );
    const payload = buildAmendmentPayload(pricing, { ...ids, retainedAmount: 0, authUserIds: {} });
    expect(payload.extras_changes).toContainEqual({
      booking_pilgrim_id: samira.id,
      extra_code: BAGGAGE,
      quantity: 0,
      unit_price: 0,
    });
    expect(payload.amounts.total_amount).toBe(3075);
    assertExtrasConsistent(payload);
  });
});

describe('buildAmendmentPayload — guards', () => {
  it('refuses a pricing with errors', () => {
    const pricing = priceAmendment(bookingA, changes({}));
    expect(() =>
      buildAmendmentPayload(pricing, { ...ids, retainedAmount: 0, authUserIds: {} }),
    ).toThrow(AmendmentNotPriceableError);
  });

  it('refuses a pricing whose discount code is still pending', () => {
    const pricing = priceAmendment(
      bookingA,
      changes({ discount: { action: 'apply', code: 'KORTING10' } }),
    );
    expect(() =>
      buildAmendmentPayload(pricing, { ...ids, retainedAmount: 0, authUserIds: {} }),
    ).toThrow(AmendmentNotPriceableError);
  });
});

/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { describe, expect, it } from 'vitest';

import {
  buildAmendmentRequest,
  buildApplyRequest,
} from '@/lib/booking-amendment/amendment-wizard-request';
import { amendmentApplyRequestSchema } from '@/lib/services/booking/amendment/amendment-apply-schema';
import { amendmentRequestSchema } from '@/lib/services/booking/amendment/amendment-request.schema';

import {
  adult,
  BAGGAGE,
  baggage,
  context,
  EMPTY_REQUEST,
  options,
  person,
  ROOMS,
  run,
  TRANSFER,
  TRIP2,
} from './amendment-wizard-fixtures';

import type { WizardContext } from '@/lib/booking-amendment/amendment-wizard-persons';
import type { WizardState } from '@/lib/booking-amendment/amendment-wizard-state';

// Testplan "Boeking wijzigen", Deel 2: every scenario as the wizard produces it.

function requestOf(state: WizardState, ctx: WizardContext) {
  const body = buildAmendmentRequest(state, ctx);
  // The server must accept exactly what the wizard sends.
  expect(amendmentRequestSchema.parse(body)).toEqual(body);
  return body;
}

const yassin = person(1, ['Yassin', 'Bakkali'], { type: 'main', email: 'rihlaah+wa01@gmail.com' });
const samira = person(2, ['Samira', 'Bakkali']);
const ilyas = person(3, ['Ilyas', 'Bakkali'], {
  email: 'rihlaah+wa02@gmail.com',
  room_type_count_id: ROOMS.t1.one,
  room_type: '1-persoonskamer',
});
const nadia = person(4, ['Nadia', 'El Idrissi'], { email: 'rihlaah+wa03@gmail.com' });

describe('booking A', () => {
  it('A1 adds Ilyas with a 1-persoonskamer and one extra bagage', () => {
    const base = options({
      persons: [yassin, samira],
      extras: [baggage(yassin.booking_pilgrim_id, 1), baggage(samira.booking_pilgrim_id, 1)],
    });
    const state = run(
      {
        type: 'addPerson',
        person: adult(['Ilyas', 'Bakkali'], 'male', '2001-01-20', 'rihlaah+wa02@gmail.com'),
      },
      { type: 'setRoom', key: 'nieuw-1', roomTypeCountId: ROOMS.t1.one },
      { type: 'setExtra', ownerKey: 'nieuw-1', code: BAGGAGE, quantity: 1 },
    );
    expect(requestOf(state, context(base))).toEqual({
      ...EMPTY_REQUEST,
      add: [
        {
          client_ref: 'nieuw-1',
          first_name: 'Ilyas',
          last_name: 'Bakkali',
          gender: 'male',
          date_of_birth: '2001-01-20',
          email: 'rihlaah+wa02@gmail.com',
          person_type_label: 'Volwassenen',
        },
      ],
      room_changes: [{ client_ref: 'nieuw-1', room_type_count_id: ROOMS.t1.one }],
      extras_changes: [{ client_ref: 'nieuw-1', extra_code: BAGGAGE, quantity: 1 }],
    });
  });

  it('A1 sends the payment link with the total the overview showed', () => {
    const base = options({ persons: [yassin, samira] });
    const state = run({
      type: 'addPerson',
      person: adult(['Ilyas', 'Bakkali'], 'male', '2001-01-20'),
    });
    const body = buildApplyRequest({
      state,
      context: context(base),
      preview: { expected_total: 5240, balance_after: 4295, credit_after: 0 },
    });
    expect(body).toMatchObject({
      expected_total: 5240,
      send_payment_link: true,
      credit_choice: { type: 'keep', online_amount: 0, cash_amount: 0, retained_amount: 0 },
    });
    expect(amendmentApplyRequestSchema.safeParse(body).success).toBe(true);
  });

  it('A3 replaces Samira by Nadia', () => {
    const base = options({ persons: [yassin, samira, ilyas] });
    const state = run({
      type: 'replacePerson',
      bookingPilgrimId: samira.booking_pilgrim_id,
      person: {
        first_name: 'Nadia',
        last_name: 'El Idrissi',
        gender: 'female',
        date_of_birth: '1990-06-14',
        email: 'rihlaah+wa03@gmail.com',
      },
    });
    expect(requestOf(state, context(base))).toEqual({
      ...EMPTY_REQUEST,
      replace: [
        {
          booking_pilgrim_id: samira.booking_pilgrim_id,
          first_name: 'Nadia',
          last_name: 'El Idrissi',
          gender: 'female',
          date_of_birth: '1990-06-14',
          email: 'rihlaah+wa03@gmail.com',
        },
      ],
    });
  });

  it('A5 removes Ilyas, drops his bagage, refunds 2.000 online and retains 90', () => {
    const base = options({
      persons: [yassin, nadia, ilyas],
      extras: [baggage(ilyas.booking_pilgrim_id, 1)],
    });
    const state = run(
      { type: 'removePerson', bookingPilgrimId: ilyas.booking_pilgrim_id },
      { type: 'setCredit', credit: { type: 'partial', online: '2000', cash: '' } },
    );
    const body = buildApplyRequest({
      state,
      context: context(base),
      preview: { expected_total: 3150, balance_after: 0, credit_after: 2090 },
    });
    expect(body).toEqual({
      ...EMPTY_REQUEST,
      remove: [{ booking_pilgrim_id: ilyas.booking_pilgrim_id, extras: 'drop', reassign_to: null }],
      expected_total: 3150,
      credit_choice: { type: 'partial', online_amount: 2000, cash_amount: 0, retained_amount: 90 },
      send_payment_link: false,
    });
  });
});

const fatima = person(10, ['Fatima Zahra', 'Amrani'], {
  type: 'main',
  email: 'rihlaah+wb01@gmail.com',
  room_type_count_id: ROOMS.t1.three,
  room_type: '3-persoonskamer',
});

describe('booking B', () => {
  it('B1 moves Fatima to a 1-persoonskamer', () => {
    const state = run({
      type: 'setRoom',
      key: fatima.booking_pilgrim_id,
      roomTypeCountId: ROOMS.t1.one,
    });
    expect(requestOf(state, context(options({ persons: [fatima] })))).toEqual({
      ...EMPTY_REQUEST,
      room_changes: [
        { booking_pilgrim_id: fatima.booking_pilgrim_id, room_type_count_id: ROOMS.t1.one },
      ],
    });
  });

  it('B1 does not send an unchanged room type', () => {
    const state = run({
      type: 'setRoom',
      key: fatima.booking_pilgrim_id,
      roomTypeCountId: ROOMS.t1.three,
    });
    expect(requestOf(state, context(options({ persons: [fatima] })))).toEqual(EMPTY_REQUEST);
  });

  it('B3 applies KORTING10 and keeps the credit', () => {
    const state = run(
      { type: 'setDiscount', action: 'apply', code: ' KORTING10 ' },
      { type: 'setCredit', credit: { type: 'keep', online: '', cash: '' } },
    );
    const body = buildApplyRequest({
      state,
      context: context(options({ persons: [fatima] })),
      preview: { expected_total: 1800, balance_after: 0, credit_after: 200 },
    });
    expect(body).toEqual({
      ...EMPTY_REQUEST,
      discount: { action: 'apply', code: 'KORTING10' },
      expected_total: 1800,
      credit_choice: { type: 'keep', online_amount: 0, cash_amount: 0, retained_amount: 0 },
      send_payment_link: false,
    });
  });

  it('B5 replaces the code by VAST100', () => {
    const state = run({ type: 'setDiscount', action: 'replace', code: 'VAST100' });
    const base = options({ persons: [fatima], discountCode: 'KORTING10' });
    expect(requestOf(state, context(base)).discount).toEqual({
      action: 'replace',
      code: 'VAST100',
    });
  });

  it('B6 removes the code (code null)', () => {
    const state = run({ type: 'setDiscount', action: 'remove', code: 'VAST100' });
    const base = options({ persons: [fatima], discountCode: 'VAST100' });
    expect(requestOf(state, context(base))).toEqual({
      ...EMPTY_REQUEST,
      discount: { action: 'remove', code: null },
    });
  });
});

const omar = person(20, ['Omar', 'Haddou'], { type: 'main', email: 'rihlaah+wc01@gmail.com' });
const leila = person(21, ['Leila', 'Haddou'], { email: 'rihlaah+wc03@gmail.com' });
const sara = person(22, ['Sara', 'Haddou'], {
  person_type_label: "Baby's",
  room_places: 0,
  room_type_count_id: null,
  room_type: null,
});

describe('booking C', () => {
  it('C1 removes Leila, drops her bagage and refunds the full credit online', () => {
    const base = options({
      persons: [omar, leila, sara],
      extras: [baggage(omar.booking_pilgrim_id, 1), baggage(leila.booking_pilgrim_id, 2)],
    });
    const state = run(
      { type: 'removePerson', bookingPilgrimId: leila.booking_pilgrim_id },
      { type: 'setCredit', credit: { type: 'full', online: '1650', cash: '0' } },
    );
    const body = buildApplyRequest({
      state,
      context: context(base),
      preview: { expected_total: 1575, balance_after: 0, credit_after: 1650 },
    });
    expect(body).toEqual({
      ...EMPTY_REQUEST,
      remove: [{ booking_pilgrim_id: leila.booking_pilgrim_id, extras: 'drop', reassign_to: null }],
      expected_total: 1575,
      credit_choice: { type: 'full', online_amount: 1650, cash_amount: 0, retained_amount: 0 },
      send_payment_link: false,
    });
  });

  it('C2 replaces the main booker Omar by Karim and makes Karim main booker', () => {
    const base = options({ persons: [omar, sara] });
    const state = run(
      {
        type: 'replacePerson',
        bookingPilgrimId: omar.booking_pilgrim_id,
        person: {
          first_name: 'Karim',
          last_name: 'Ouazzani',
          gender: 'male',
          date_of_birth: '1979-12-11',
          email: 'rihlaah+wc02@gmail.com',
        },
      },
      { type: 'setMainBooker', key: omar.booking_pilgrim_id },
    );
    expect(requestOf(state, context(base))).toEqual({
      ...EMPTY_REQUEST,
      replace: [
        {
          booking_pilgrim_id: omar.booking_pilgrim_id,
          first_name: 'Karim',
          last_name: 'Ouazzani',
          gender: 'male',
          date_of_birth: '1979-12-11',
          email: 'rihlaah+wc02@gmail.com',
        },
      ],
      main_booker: omar.booking_pilgrim_id,
    });
  });
});

const hanan = person(30, ['Hanan', 'Belhaj'], {
  type: 'main',
  email: 'rihlaah+wd01@gmail.com',
  room_type_count_id: ROOMS.t1.four,
  room_type: '4-persoonskamer',
});
const khadija = person(31, ['Khadija', 'Belhaj'], {
  room_type_count_id: ROOMS.t1.four,
  room_type: '4-persoonskamer',
});
const malika = person(32, ['Malika', 'Belhaj'], {
  room_type_count_id: ROOMS.t1.four,
  room_type: '4-persoonskamer',
});

describe('booking D', () => {
  it('D1 removes Khadija and registers the full credit as cash', () => {
    const state = run(
      { type: 'removePerson', bookingPilgrimId: khadija.booking_pilgrim_id },
      { type: 'setCredit', credit: { type: 'full', online: '0', cash: '1200' } },
    );
    const body = buildApplyRequest({
      state,
      context: context(options({ persons: [hanan, khadija] })),
      preview: { expected_total: 1200, balance_after: 0, credit_after: 1200 },
    });
    expect(body).toMatchObject({
      remove: [
        { booking_pilgrim_id: khadija.booking_pilgrim_id, extras: 'drop', reassign_to: null },
      ],
      credit_choice: { type: 'full', online_amount: 0, cash_amount: 1200, retained_amount: 0 },
    });
  });

  it('D2 adds Malika in the 4-persoonskamer without a payment link', () => {
    const state = run(
      { type: 'addPerson', person: adult(['Malika', 'Belhaj'], 'female', '1999-02-02') },
      { type: 'setRoom', key: 'nieuw-1', roomTypeCountId: ROOMS.t1.four },
      { type: 'setSendPaymentLink', value: false },
    );
    const body = buildApplyRequest({
      state,
      context: context(options({ persons: [hanan] })),
      preview: { expected_total: 2400, balance_after: 1200, credit_after: 0 },
    });
    expect(body).toMatchObject({
      add: [expect.objectContaining({ client_ref: 'nieuw-1', email: null, gender: 'female' })],
      room_changes: [{ client_ref: 'nieuw-1', room_type_count_id: ROOMS.t1.four }],
      send_payment_link: false,
    });
  });

  it('D3 moves the booking to T2 with both persons in the 2-persoonskamer', () => {
    const base = options({ persons: [hanan, malika] });
    const target = options({ persons: [hanan, malika], offerTrip: TRIP2 });
    const state = run(
      { type: 'selectTrip', tripId: TRIP2 },
      {
        type: 'applyRoomSuggestions',
        suggestions: [
          { booking_pilgrim_id: hanan.booking_pilgrim_id, room_type_count_id: ROOMS.t2.four },
          { booking_pilgrim_id: malika.booking_pilgrim_id, room_type_count_id: ROOMS.t2.four },
        ],
      },
      { type: 'setRoom', key: hanan.booking_pilgrim_id, roomTypeCountId: ROOMS.t2.two },
      { type: 'setRoom', key: malika.booking_pilgrim_id, roomTypeCountId: ROOMS.t2.two },
    );
    expect(requestOf(state, context(base, target))).toEqual({
      ...EMPTY_REQUEST,
      trip_change: { to_trip_id: TRIP2 },
      room_changes: [
        { booking_pilgrim_id: hanan.booking_pilgrim_id, room_type_count_id: ROOMS.t2.two },
        { booking_pilgrim_id: malika.booking_pilgrim_id, room_type_count_id: ROOMS.t2.two },
      ],
    });
  });

  it('D3 sends the preselected suggestions when the organizer keeps them', () => {
    const base = options({ persons: [hanan] });
    const target = options({ persons: [hanan], offerTrip: TRIP2 });
    const state = run(
      { type: 'selectTrip', tripId: TRIP2 },
      {
        type: 'applyRoomSuggestions',
        suggestions: [
          { booking_pilgrim_id: hanan.booking_pilgrim_id, room_type_count_id: ROOMS.t2.four },
        ],
      },
    );
    expect(requestOf(state, context(base, target)).room_changes).toEqual([
      { booking_pilgrim_id: hanan.booking_pilgrim_id, room_type_count_id: ROOMS.t2.four },
    ]);
  });
});

describe('booking E and F', () => {
  const bilal = person(40, ['Bilal', 'Chaouki'], { type: 'main', email: 'rihlaah+we01@gmail.com' });
  const soufiane = person(50, ['Soufiane', 'Rahmouni'], { type: 'main', email: 'wf01@x.nl' });

  it('E1 adds Hamza in a 1-persoonskamer with a payment link', () => {
    const state = run(
      { type: 'addPerson', person: adult(['Hamza', 'Chaouki'], 'male', '1996-05-25') },
      { type: 'setRoom', key: 'nieuw-1', roomTypeCountId: ROOMS.t1.one },
    );
    const body = buildApplyRequest({
      state,
      context: context(options({ persons: [bilal] })),
      preview: { expected_total: 5000, balance_after: 5000, credit_after: 0 },
    });
    expect(body).toMatchObject({
      add: [expect.objectContaining({ first_name: 'Hamza', date_of_birth: '1996-05-25' })],
      room_changes: [{ client_ref: 'nieuw-1', room_type_count_id: ROOMS.t1.one }],
      send_payment_link: true,
    });
  });

  it('E3 adds the Luchthaventransfer at booking level', () => {
    const state = run({ type: 'setExtra', ownerKey: null, code: TRANSFER, quantity: 1 });
    expect(requestOf(state, context(options({ persons: [bilal] }))).extras_changes).toEqual([
      { extra_code: TRANSFER, quantity: 1 },
    ]);
  });

  it('F1 adds Mehdi and keeps the discount from the booking', () => {
    const state = run(
      { type: 'addPerson', person: adult(['Mehdi', 'Rahmouni'], 'male', '2003-07-07') },
      { type: 'setRoom', key: 'nieuw-1', roomTypeCountId: ROOMS.t1.one },
    );
    const body = requestOf(state, context(options({ persons: [soufiane], discountCode: 'PP50' })));
    expect(body.discount).toEqual({ action: 'keep', code: null });
    expect(body.room_changes).toEqual([
      { client_ref: 'nieuw-1', room_type_count_id: ROOMS.t1.one },
    ]);
  });
});

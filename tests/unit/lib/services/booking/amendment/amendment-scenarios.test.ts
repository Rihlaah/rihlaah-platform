/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { describe, expect, it } from 'vitest';

import { settleDiscountDecision } from '@/lib/services/booking/amendment/amendment-discount';
import { buildAmendmentPayload } from '@/lib/services/booking/amendment/amendment-payload';
import { buildAmendmentPreview } from '@/lib/services/booking/amendment/amendment-preview';
import { priceAmendment } from '@/lib/services/booking/amendment/amendment-pricer';

import {
  BAGGAGE,
  balance,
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

import type { AmendmentPricing } from '@/lib/services/booking/amendment/amendment-types';

// Testplan "Boeking wijzigen", Deel 2: every amount below is the test plan's.

const NO_PAYLOAD_IDS = { amendmentId: uuid(900), actorAuthUserId: uuid(901), authUserIds: {} };

function lineFor(pricing: AmendmentPricing, label: string) {
  return pricing.lines.find((line) => line.label === label);
}

function codes(issues: Array<{ code: string }>): string[] {
  return issues.map((issue) => issue.code);
}

// ---------------------------------------------------------------- booking A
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
  assignedPilgrimIds: [yassin.pilgrim_id as string, samira.pilgrim_id as string],
});

const addIlyas = {
  add: [newAdult('n1', ['Ilyas', 'Bakkali'], 'rihlaah+wa02@gmail.com')],
  room_changes: [{ client_ref: 'n1', room_type_count_id: IDS.t1.one }],
  extras_changes: [{ client_ref: 'n1', extra_code: BAGGAGE, quantity: 1 }],
};

describe('A1 — add a person after completion', () => {
  const pricing = priceAmendment(bookingA, changes(addIlyas));
  const preview = buildAmendmentPreview(pricing, balance(3150, 945));

  it('totals 5.240 with 945 paid and 4.295 open; the deposit stays 945', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.old_total).toBe(3150);
    expect(preview.new_total).toBe(5240);
    expect(preview.expected_total).toBe(5240);
    expect(preview.paid).toBe(945);
    expect(preview.balance_after).toBe(4295);
    expect(preview.credit_after).toBe(0);
    expect(preview.deposit_amount).toBe(945);
    expect(preview.trip.new).toBeNull();
  });

  it('keeps 1.500 + 75 for Yassin and Samira, prices Ilyas at 2.000 + 90', () => {
    for (const name of ['Yassin Bakkali', 'Samira Bakkali']) {
      expect(lineFor(pricing, `${name} — 2-persoonskamer`)).toEqual({
        label: `${name} — 2-persoonskamer`,
        old: 1500,
        new: 1500,
        price_source: 'booking',
      });
      expect(lineFor(pricing, `${name} — Extra bagage 23 kg`)).toMatchObject({
        old: 75,
        new: 75,
        price_source: 'booking',
      });
    }
    expect(lineFor(pricing, 'Ilyas Bakkali — 1-persoonskamer')).toEqual({
      label: 'Ilyas Bakkali — 1-persoonskamer',
      old: null,
      new: 2000,
      price_source: 'current',
    });
    expect(lineFor(pricing, 'Ilyas Bakkali — Extra bagage 23 kg')).toMatchObject({
      old: null,
      new: 90,
      price_source: 'current',
    });
  });

  it('keeps room 201 (no room-assignment warning) and splits extras by price', () => {
    expect(preview.warnings).toEqual([]);
    expect(pricing.roomSelection).toEqual([
      room(IDS.t1.two, '2-persoonskamer', 2, 1500),
      room(IDS.t1.one, '1-persoonskamer', 1, 2000),
    ]);
    expect(pricing.extrasSelection).toEqual([
      extraLine(BAGGAGE, 2, 75),
      { ...extraLine(BAGGAGE, 1, 90), total_price: 90 },
    ]);
  });
});

describe('A5 — remove a person after full payment, keep 90 as fee', () => {
  const ilyas = person(3, ['Ilyas', 'Bakkali'], {
    email: 'rihlaah+wa02@gmail.com',
    preferred_roomtype: '1-persoonskamer',
  });
  const nadia = { ...samira, first_name: 'Nadia', last_name: 'El Idrissi' };
  const afterA4 = booking({
    totalAmount: 5240,
    depositAmount: 945,
    roomSelection: [
      room(IDS.t1.two, '2-persoonskamer', 2, 1500),
      room(IDS.t1.one, '1-persoonskamer', 1, 2000),
    ],
    extrasSelection: [extraLine(BAGGAGE, 2, 75), extraLine(BAGGAGE, 1, 90)],
    persons: [yassin, nadia, ilyas],
    personExtras: [
      personExtra(yassin.id, 1, 75),
      personExtra(nadia.id, 1, 75),
      personExtra(ilyas.id, 1, 90),
    ],
  });
  const pricing = priceAmendment(
    afterA4,
    changes({ remove: [{ booking_pilgrim_id: ilyas.id, extras: 'drop' }] }),
  );
  const preview = buildAmendmentPreview(pricing, balance(5240, 5240));

  it('previews total 3.150 and a credit of 2.090 (2.000 + 90 off)', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.new_total).toBe(3150);
    expect(preview.credit_after).toBe(2090);
    expect(preview.balance_after).toBe(0);
    expect(lineFor(pricing, 'Ilyas Bakkali — 1-persoonskamer')).toMatchObject({
      old: 2000,
      new: null,
    });
    expect(lineFor(pricing, 'Ilyas Bakkali — Extra bagage 23 kg')).toMatchObject({
      old: 90,
      new: null,
    });
  });

  it('builds a payload with retained 90 and total 3.240 (D1)', () => {
    const payload = buildAmendmentPayload(pricing, { ...NO_PAYLOAD_IDS, retainedAmount: 90 });
    expect(payload.retained_amount).toBe(90);
    expect(payload.amounts.total_amount).toBe(3240);
    expect(payload.amounts.discount_amount).toBe(0);
    expect(payload.extras_selection).toEqual([extraLine(BAGGAGE, 2, 75)]);
    expect(payload.remove).toEqual([
      { booking_pilgrim_id: ilyas.id, extras: 'drop', reassign_to: null },
    ]);
  });
});

// ---------------------------------------------------------------- booking B
const fatima = person(10, ['Fatima Zahra', 'Amrani'], {
  type: 'main',
  email: 'rihlaah+wb01@gmail.com',
  preferred_roomtype: '1-persoonskamer',
});
const bookingBAfterB2 = booking({
  totalAmount: 2000,
  roomSelection: [room(IDS.t1.one, '1-persoonskamer', 1, 2000)],
  persons: [fatima],
});

describe('B1 — from a shared 3-person room to a single room', () => {
  const bookingB = booking({
    totalAmount: 1350,
    roomSelection: [room(IDS.t1.three, '3-persoonskamer', 1, 1350)],
    persons: [{ ...fatima, preferred_roomtype: '3-persoonskamer' }],
    assignedPilgrimIds: [fatima.pilgrim_id as string],
  });
  const pricing = priceAmendment(
    bookingB,
    changes({ room_changes: [{ booking_pilgrim_id: fatima.id, room_type_count_id: IDS.t1.one }] }),
  );
  const preview = buildAmendmentPreview(pricing, balance(1350, 1350));

  it('prices the single room at the current 2.000: total 2.000, open 650', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.new_total).toBe(2000);
    expect(preview.balance_after).toBe(650);
    expect(lineFor(pricing, 'Fatima Zahra Amrani — 1-persoonskamer')).toEqual({
      label: 'Fatima Zahra Amrani — 1-persoonskamer',
      old: 1350,
      new: 2000,
      price_source: 'current',
    });
  });

  it('warns that the room assignment of 1 person is lost', () => {
    expect(preview.warnings).toEqual([
      { code: 'ROOM_ASSIGNMENT_LOST', persons: ['Fatima Zahra Amrani'] },
    ]);
  });
});

describe('B3 — apply KORTING10 afterwards, keep the credit', () => {
  const pending = priceAmendment(
    bookingBAfterB2,
    changes({ discount: { action: 'apply', code: 'KORTING10' } }),
  );
  const pricing = settleDiscountDecision(pending, {
    status: 'applied',
    discount: { codeId: uuid(500), code: 'KORTING10', amount: 200 },
  });
  const preview = buildAmendmentPreview(pricing, balance(2000, 2000));

  it('asks fn_apply_discount_code with gross 2.000 and pax 1', () => {
    expect(pending.discount).toMatchObject({ action: 'apply', code: 'KORTING10', pending: true });
    expect(pending.amounts.grossAmount).toBe(2000);
    expect(pending.pax).toBe(1);
  });

  it('gives discount 200, total 1.800 and credit 200', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.discount).toEqual({ old: 0, new: 200 });
    expect(preview.new_total).toBe(1800);
    expect(preview.credit_after).toBe(200);
  });
});

describe('B5 — replace KORTING10 by VAST100', () => {
  const withKorting = booking({
    ...bookingBAfterB2,
    totalAmount: 1800,
    discountAmount: 200,
    discountCode: 'KORTING10',
    discountSnapshot: {
      code: 'KORTING10',
      discount_type: 'percentage',
      discount_scope: 'total',
      value: 10,
    },
  });
  const pricing = settleDiscountDecision(
    priceAmendment(withKorting, changes({ discount: { action: 'replace', code: 'VAST100' } })),
    { status: 'applied', discount: { codeId: uuid(501), code: 'VAST100', amount: 100 } },
  );
  const preview = buildAmendmentPreview(pricing, balance(1800, 1800));

  it('gives discount 100, total 1.900 and open 100', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.discount).toEqual({ old: 200, new: 100 });
    expect(preview.new_total).toBe(1900);
    expect(preview.balance_after).toBe(100);
  });
});

describe('B6 — remove the discount code', () => {
  const withVast = booking({
    ...bookingBAfterB2,
    totalAmount: 1900,
    discountAmount: 100,
    discountCode: 'VAST100',
    discountSnapshot: {
      code: 'VAST100',
      discount_type: 'fixed',
      discount_scope: 'total',
      value: 100,
    },
  });
  const pricing = priceAmendment(withVast, changes({ discount: { action: 'remove' } }));
  const preview = buildAmendmentPreview(pricing, balance(1900, 1800));

  it('totals 2.000 with 200 open and warns the pilgrim pays more', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.new_total).toBe(2000);
    expect(preview.balance_after).toBe(200);
    expect(codes(preview.warnings)).toEqual(['DISCOUNT_REMOVED_PAY_MORE']);
  });
});

// ---------------------------------------------------------------- booking C
describe('C1 — remove Leila, her 2 × 75 go off at the booking price', () => {
  const omar = person(20, ['Omar', 'Haddou'], {
    type: 'main',
    email: 'rihlaah+wc01@gmail.com',
    preferred_roomtype: '2-persoonskamer',
  });
  const leila = person(21, ['Leila', 'Haddou'], {
    email: 'rihlaah+wc03@gmail.com',
    preferred_roomtype: '2-persoonskamer',
  });
  const sara = person(22, ['Sara', 'Haddou'], { person_type_label: "Baby's" });
  const bookingC = booking({
    totalAmount: 3225,
    roomSelection: [room(IDS.t1.two, '2-persoonskamer', 2, 1500)],
    extrasSelection: [extraLine(BAGGAGE, 3, 75)],
    persons: [omar, leila, sara],
    personExtras: [personExtra(omar.id, 1), personExtra(leila.id, 2)],
  });
  const pricing = priceAmendment(
    bookingC,
    changes({ remove: [{ booking_pilgrim_id: leila.id, extras: 'drop' }] }),
  );
  const preview = buildAmendmentPreview(pricing, balance(3225, 3225));

  it('removes 1.500 + 2 × 75 (not 1.600 and 90)', () => {
    expect(lineFor(pricing, 'Leila Haddou — 2-persoonskamer')).toMatchObject({
      old: 1500,
      new: null,
      price_source: 'booking',
    });
    expect(lineFor(pricing, 'Leila Haddou — Extra bagage 23 kg')).toMatchObject({
      old: 150,
      new: null,
    });
  });

  // CONFLICT with the test plan, reported (report-645.md): the plan says total
  // 1.650 and credit 1.575, but 3.225 − 1.500 − 2 × 75 = 1.575 remains (Omar
  // 1.500 + his bag 75 + baby 0) and the credit is 1.650. The amounts are
  // swapped in the plan; this test asserts the price rules.
  it('leaves total 1.575 and a credit of 1.650 (test plan swaps the two)', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.new_total).toBe(1575);
    expect(preview.credit_after).toBe(1650);
  });

  it('warns about the extras of the removed person', () => {
    expect(preview.warnings).toEqual([
      {
        code: 'EXTRAS_OF_REMOVED_PERSON',
        person: 'Leila Haddou',
        extras: [{ name: 'Extra bagage 23 kg', quantity: 2 }],
      },
    ]);
  });
});

// ---------------------------------------------------------------- booking D
const hanan = person(30, ['Hanan', 'Belhaj'], {
  type: 'main',
  email: 'rihlaah+wd01@gmail.com',
  preferred_roomtype: '4-persoonskamer',
});

describe('D2 — add a person in the shared 4-person room', () => {
  const afterD1 = booking({
    totalAmount: 1200,
    roomSelection: [room(IDS.t1.four, '4-persoonskamer', 1, 1200)],
    persons: [hanan],
  });
  const pricing = priceAmendment(
    afterD1,
    changes({
      add: [{ ...newAdult('n1', ['Malika', 'Belhaj']), gender: 'female' }],
      room_changes: [{ client_ref: 'n1', room_type_count_id: IDS.t1.four }],
    }),
  );
  const preview = buildAmendmentPreview(pricing, balance(1200, 1200));

  it('totals 2.400 with 1.200 open in one 4-person line', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.new_total).toBe(2400);
    expect(preview.balance_after).toBe(1200);
    expect(pricing.roomSelection).toEqual([room(IDS.t1.four, '4-persoonskamer', 2, 1200)]);
  });
});

describe('D3 — move the booking to trip T2', () => {
  const malika = person(31, ['Malika', 'Belhaj'], { preferred_roomtype: '4-persoonskamer' });
  const bookingD = booking({
    totalAmount: 2400,
    roomSelection: [room(IDS.t1.four, '4-persoonskamer', 2, 1200)],
    persons: [hanan, malika],
  });
  const tripChange = { trip_change: { to_trip_id: IDS.trip2 } };
  const options = { targetTrip: tripOffer('T2') };
  const pricing = priceAmendment(
    bookingD,
    changes(
      {
        ...tripChange,
        room_changes: [
          { booking_pilgrim_id: hanan.id, room_type_count_id: IDS.t2.two },
          { booking_pilgrim_id: malika.id, room_type_count_id: IDS.t2.two },
        ],
      },
      options,
    ),
  );
  const preview = buildAmendmentPreview(pricing, balance(2400, 2400));

  it('prices both at T2’s current 1.600: total 3.200, open 800', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.new_total).toBe(3200);
    expect(preview.balance_after).toBe(800);
    expect(lineFor(pricing, 'Hanan Belhaj — 2-persoonskamer')).toEqual({
      label: 'Hanan Belhaj — 2-persoonskamer',
      old: 1200,
      new: 1600,
      price_source: 'current',
    });
  });

  it('shows old → new trip and suggests T2’s 4-person room per person', () => {
    expect(preview.trip).toEqual({
      old: { id: IDS.trip1, name: 'Testreis wijzigen', start_date: '2027-01-29' },
      new: { id: IDS.trip2, name: 'Testreis vertrek', start_date: '2026-12-30' },
    });
    expect(preview.room_type_suggestions).toEqual([
      { booking_pilgrim_id: hanan.id, room_type_count_id: IDS.t2.four },
      { booking_pilgrim_id: malika.id, room_type_count_id: IDS.t2.four },
    ]);
  });

  it('preselects the suggestion when the wizard sends no room choice', () => {
    const preselected = priceAmendment(bookingD, changes(tripChange, options));
    expect(preselected.errors).toEqual([]);
    expect(preselected.roomSelection).toEqual([room(IDS.t2.four, '4-persoonskamer', 2, 1200)]);
  });

  it('asks for a room type when T2 has no room with the same name', () => {
    const t2 = tripOffer('T2');
    const withoutFour = {
      ...t2,
      roomTypes: t2.roomTypes.filter((type) => type.id !== IDS.t2.four),
    };
    const missing = priceAmendment(bookingD, changes(tripChange, { targetTrip: withoutFour }));
    expect(missing.roomTypeSuggestions).toEqual([
      { booking_pilgrim_id: hanan.id, room_type_count_id: null },
      { booking_pilgrim_id: malika.id, room_type_count_id: null },
    ]);
    expect(missing.errors).toEqual([
      { code: 'ROOM_TYPE_REQUIRED', persons: ['Hanan Belhaj', 'Malika Belhaj'] },
    ]);
  });
});

// ---------------------------------------------------------------- booking E
describe('E1 — change before anything is paid', () => {
  const bilal = person(40, ['Bilal', 'Chaouki'], {
    type: 'main',
    email: 'rihlaah+we01@gmail.com',
    preferred_roomtype: '2-persoonskamer',
    pilgrim_id: null,
  });
  const ayoub = person(41, ['Mede-reiziger', '(nog invullen)'], {
    preferred_roomtype: '2-persoonskamer',
    pilgrim_id: null,
  });
  const bookingE = booking({
    totalAmount: 3000,
    depositAmount: 900,
    roomSelection: [room(IDS.t1.two, '2-persoonskamer', 2, 1500)],
    persons: [bilal, ayoub],
  });
  const pricing = priceAmendment(
    bookingE,
    changes({
      add: [newAdult('n1', ['Hamza', 'Chaouki'])],
      room_changes: [{ client_ref: 'n1', room_type_count_id: IDS.t1.one }],
    }),
  );
  const preview = buildAmendmentPreview(pricing, balance(3000, 0));

  it('totals 5.000 (3.000 + single room 2.000) and keeps deposit 900', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.new_total).toBe(5000);
    expect(preview.deposit_amount).toBe(900);
    expect(preview.paid).toBe(0);
    expect(preview.balance_after).toBe(5000);
  });
});

// ---------------------------------------------------------------- booking F
describe('F1 — add a person while PP50 (now 75 and expired) is on the booking', () => {
  const soufiane = person(50, ['Soufiane', 'Rahmouni'], {
    type: 'main',
    email: 'rihlaah+wf01@gmail.com',
    preferred_roomtype: '2-persoonskamer',
  });
  const amina = person(51, ['Amina', 'Rahmouni'], { preferred_roomtype: '2-persoonskamer' });
  const bookingF = booking({
    totalAmount: 2900,
    discountAmount: 100,
    discountCode: 'PP50',
    discountSnapshot: {
      code: 'PP50',
      discount_type: 'fixed',
      discount_scope: 'per_pax',
      value: 50,
    },
    roomSelection: [room(IDS.t1.two, '2-persoonskamer', 2, 1500)],
    persons: [soufiane, amina],
  });
  const pricing = priceAmendment(
    bookingF,
    changes({
      add: [newAdult('n1', ['Mehdi', 'Rahmouni'])],
      room_changes: [{ client_ref: 'n1', room_type_count_id: IDS.t1.one }],
    }),
  );
  const preview = buildAmendmentPreview(pricing, balance(2900, 2900));

  it('gives 3 × 50 = 150 from the snapshot without asking the code', () => {
    expect(pricing.discount).toMatchObject({ action: 'keep', amount: 150, pending: false });
    expect(preview.discount).toEqual({ old: 100, new: 150 });
  });

  it('totals 4.850 (5.000 − 150) with 1.950 open', () => {
    expect(preview.errors).toEqual([]);
    expect(preview.new_total).toBe(4850);
    expect(preview.balance_after).toBe(1950);
  });
});

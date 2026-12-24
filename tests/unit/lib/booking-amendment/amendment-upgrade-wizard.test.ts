/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { describe, expect, it } from 'vitest';

import {
  quantityAfterChange,
  upgradeIsOn,
  upgradeTotal,
  type WizardContext,
} from '@/lib/booking-amendment/amendment-wizard-persons';
import { buildAmendmentRequest } from '@/lib/booking-amendment/amendment-wizard-request';
import { assignUpgrade } from '@/lib/booking-amendment/upgrade-rules';
import { amendmentRequestSchema } from '@/lib/services/booking/amendment/amendment-request.schema';

import {
  adult,
  context,
  EMPTY_REQUEST,
  options,
  person,
  run,
  TRIP2,
} from './amendment-wizard-fixtures';

import type { WizardAction, WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { AmendmentOptions } from '@/lib/services/booking/amendment/amendment-options';

// Card #812: the hotel upgrade of "Boeking wijzigen" is one switch for the whole booking. The
// wizard derives it per person from the persons as they are when the request is built.

const PRICE = 600;
const CODE = 'UP';
const UPGRADE = {
  code: CODE,
  name: 'Hotel-upgrade The Address',
  price_type: 'per_person',
  unit_price: PRICE,
  max_per_person: 1,
  upgrade: {
    hotel_id: 'address',
    hotel_name: 'The Address',
    standard_hotel_id: 'voco',
    city: 'Mekka',
  },
};

const yusuf = person(1, ['Yusuf', 'A'], { type: 'main', email: 'y@example.com' });
const aisha = person(2, ['Aisha', 'A']);
const omar = person(3, ['Omar', 'A'], { person_type_label: 'Kinderen' });
const noor = person(4, ['Noor', 'A'], { room_places: 0, person_type_label: "Baby's" });
const family = [yusuf, aisha, omar, noor];

function held(owner: { booking_pilgrim_id: string } | null, amount = PRICE) {
  return {
    booking_pilgrim_id: owner?.booking_pilgrim_id ?? null,
    extra_code: CODE,
    name: UPGRADE.name,
    price_type: 'per_person',
    quantity: 1,
    amount,
  };
}

function withUpgrade(persons = family, heldBy: Array<ReturnType<typeof held>> = []) {
  const base = options({ persons });
  return {
    ...base,
    extras: [UPGRADE],
    extras_held: heldBy,
    person_types: [...base.person_types, { name: 'Kinderen', label: 'Kind', room_places: 1 }],
  } satisfies AmendmentOptions;
}

function requestOf(state: WizardState, ctx: WizardContext) {
  const body = buildAmendmentRequest(state, ctx);
  expect(amendmentRequestSchema.parse(body)).toEqual(body);
  return body;
}

const give = (id: string, quantity = 1) => ({
  booking_pilgrim_id: id,
  extra_code: CODE,
  quantity,
});
const newAdult = (name: string) => ({
  type: 'addPerson' as const,
  person: adult([name, 'A'], 'male', '2001-01-20'),
});
const switchOn: WizardAction = { type: 'setUpgrade', code: CODE, on: true };
const switchOff: WizardAction = { type: 'setUpgrade', code: CODE, on: false };

describe('assignUpgrade', () => {
  const holder = (key: string, held = 0, hasBed = true, isNew = false) => ({
    key,
    hasBed,
    isNew,
    held,
  });

  it('gives everyone with a bed one, and nobody without a bed', () => {
    const holders = [holder('a'), holder('b'), holder('baby', 0, false)];

    expect(assignUpgrade({ on: true, holders, pool: 0 })).toEqual({
      persons: { a: 1, b: 1, baby: 0 },
      pool: 0,
    });
  });

  it('takes it from everyone when off', () => {
    const holders = [holder('a', 1), holder('b', 1)];

    expect(assignUpgrade({ on: false, holders, pool: 2 })).toEqual({
      persons: { a: 0, b: 0 },
      pool: 0,
    });
  });

  it('lets the unassigned quantity cover persons, and gives an added person one first', () => {
    const holders = [holder('a'), holder('b'), holder('new', 0, true, true)];

    expect(assignUpgrade({ on: true, holders, pool: 2 })).toEqual({
      persons: { a: 0, b: 0, new: 1 },
      pool: 2,
    });
  });

  it('lets an unassigned quantity beyond the persons lapse', () => {
    expect(assignUpgrade({ on: true, holders: [holder('a')], pool: 3 })).toEqual({
      persons: { a: 0 },
      pool: 1,
    });
  });
});

describe('the switch', () => {
  it('is off for a booking without the upgrade and on for one that holds it', () => {
    const off = context(withUpgrade());
    const on = context(withUpgrade(family, [held(yusuf), held(aisha), held(omar)]));

    expect(upgradeIsOn(run(), off, CODE)).toBe(false);
    expect(upgradeIsOn(run(), on, CODE)).toBe(true);
    expect(upgradeIsOn(run(switchOn), off, CODE)).toBe(true);
    expect(upgradeIsOn(run(switchOff), on, CODE)).toBe(false);
  });

  it('sends nothing while the organizer leaves the upgrade as it is', () => {
    const ctx = context(withUpgrade(family, [held(yusuf), held(aisha), held(omar)]));

    expect(requestOf(run(), ctx)).toEqual(EMPTY_REQUEST);
  });
});

describe('switching the upgrade on', () => {
  const ctx = context(withUpgrade());

  it('gives the 2 adults and the child with a bed one each, per person, and the baby nothing', () => {
    expect(requestOf(run(switchOn), ctx).extras_changes).toEqual([
      give(yusuf.booking_pilgrim_id),
      give(aisha.booking_pilgrim_id),
      give(omar.booking_pilgrim_id),
    ]);
  });

  it('shows 3 persons with a bed and a total of 1800', () => {
    const state = run(switchOn);

    expect(upgradeTotal(state, ctx, UPGRADE)).toEqual({ persons: 3, total: 3 * PRICE });
  });

  it('adds the surcharge of an added adult after the switch was set', () => {
    const state = run(switchOn, newAdult('Samir'));

    expect(requestOf(state, ctx).extras_changes).toEqual([
      give(yusuf.booking_pilgrim_id),
      give(aisha.booking_pilgrim_id),
      give(omar.booking_pilgrim_id),
      { client_ref: 'nieuw-1', extra_code: CODE, quantity: 1 },
    ]);
    expect(upgradeTotal(state, ctx, UPGRADE).total).toBe(4 * PRICE);
  });

  it('gives an added baby without a bed nothing', () => {
    const baby = { ...adult(['Lina', 'A'], 'female', '2027-01-01'), person_type_label: "Baby's" };
    const state = run(switchOn, { type: 'addPerson', person: baby });

    expect(requestOf(state, ctx).extras_changes).toHaveLength(3);
    expect(quantityAfterChange(state, ctx, { ownerKey: 'nieuw-1', code: CODE })).toBe(0);
    expect(upgradeTotal(state, ctx, UPGRADE).total).toBe(3 * PRICE);
  });

  it('is off without a person with a bed', () => {
    const babies = context(withUpgrade([noor]));

    expect(requestOf(run(switchOn), babies).extras_changes).toEqual([]);
    expect(upgradeTotal(run(switchOn), babies, UPGRADE)).toEqual({ persons: 0, total: 0 });
  });
});

describe('a booking that holds the upgrade', () => {
  const everyone = [held(yusuf), held(aisha), held(omar)];
  const ctx = context(withUpgrade(family, everyone));

  it('gives an added adult the upgrade and leaves the three who have it as they are', () => {
    const state = run(newAdult('Samir'));

    expect(requestOf(state, ctx).extras_changes).toEqual([
      { client_ref: 'nieuw-1', extra_code: CODE, quantity: 1 },
    ]);
  });

  it('lets the upgrade of a removed adult lapse without a choice to link it', () => {
    const state = run({ type: 'removePerson', bookingPilgrimId: omar.booking_pilgrim_id });
    const body = requestOf(state, ctx);

    expect(body.remove).toEqual([
      { booking_pilgrim_id: omar.booking_pilgrim_id, extras: 'drop', reassign_to: null },
    ]);
    expect(body.extras_changes).toEqual([]);
    expect(upgradeTotal(state, ctx, UPGRADE)).toEqual({ persons: 2, total: 2 * PRICE });
  });

  it('keeps the original price of who had it and prices an added person today', () => {
    const cheaper = context(
      withUpgrade(family, [held(yusuf, 500), held(aisha, 500), held(omar, 500)]),
    );
    const state = run(newAdult('Samir'));

    expect(upgradeTotal(state, cheaper, UPGRADE)).toEqual({ persons: 4, total: 3 * 500 + PRICE });
  });

  it('removes one and adds one in the same change: exactly the persons with a bed who remain', () => {
    const state = run(
      { type: 'removePerson', bookingPilgrimId: aisha.booking_pilgrim_id },
      newAdult('Samir'),
    );

    expect(requestOf(state, ctx).extras_changes).toEqual([
      { client_ref: 'nieuw-1', extra_code: CODE, quantity: 1 },
    ]);
    expect(upgradeTotal(state, ctx, UPGRADE).persons).toBe(3);
  });

  it('takes the upgrade from everyone with the switch off', () => {
    expect(requestOf(run(switchOff), ctx).extras_changes).toEqual([
      give(yusuf.booking_pilgrim_id, 0),
      give(aisha.booking_pilgrim_id, 0),
      give(omar.booking_pilgrim_id, 0),
    ]);
  });

  it('lets the upgrade lapse for everyone on a trip without one', () => {
    const target = { ...options({ persons: family, offerTrip: TRIP2 }), extras: [] };
    const moved = context(withUpgrade(family, everyone), target);
    const state = run({ type: 'selectTrip', tripId: TRIP2 });

    expect(requestOf(state, moved).extras_changes).toEqual([]);
    expect(
      quantityAfterChange(state, moved, { ownerKey: yusuf.booking_pilgrim_id, code: CODE }),
    ).toBe(0);
  });
});

describe('a booking that holds the upgrade for part of the persons', () => {
  it('gives the others the upgrade, as the whole booking has it', () => {
    const ctx = context(withUpgrade(family, [held(yusuf)]));

    expect(requestOf(run(), ctx).extras_changes).toEqual([
      give(aisha.booking_pilgrim_id),
      give(omar.booking_pilgrim_id),
    ]);
  });

  it('keeps a quantity that is not yet assigned to a person when it covers them', () => {
    const pool = { ...held(null), quantity: 3 };
    const ctx = context(withUpgrade(family, [pool]));

    expect(requestOf(run(), ctx).extras_changes).toEqual([]);
    expect(requestOf(run(newAdult('Samir')), ctx).extras_changes).toEqual([
      { client_ref: 'nieuw-1', extra_code: CODE, quantity: 1 },
    ]);
  });
});

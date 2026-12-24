/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { describe, expect, it } from 'vitest';

import { errorText } from '@/lib/booking-amendment/amendment-copy';
import { partialUpgrades } from '@/lib/booking-amendment/upgrade-rules';
import { priceAmendment } from '@/lib/services/booking/amendment/amendment-pricer';

import { booking, changes, person, tripOffer } from './amendment-fixtures';

import type { ExtraOffer } from '@/lib/services/booking/amendment/amendment-types';

// Card #812: a hotel upgrade is for the whole booking, so an amendment never gives it to only
// part of the persons with a bed.

const PRICE = 600;
const UPGRADE: ExtraOffer = {
  code: 'UP',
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
const OTHER_HOTEL: ExtraOffer = {
  ...UPGRADE,
  code: 'UP2',
  name: 'Hotel-upgrade Pullman',
  upgrade: { ...UPGRADE.upgrade!, hotel_id: 'pullman' },
};
const SENTENCE =
  'Een hotelupgrade geldt voor de hele boeking: iedereen met een bed krijgt de upgrade.';

const yusuf = person(1, ['Yusuf', 'A'], { type: 'main', email: 'y@example.com' });
const aisha = person(2, ['Aisha', 'A']);
const omar = person(3, ['Omar', 'A']);
const noor = person(4, ['Noor', 'A'], { person_type_label: "Baby's" });
const adults = [yusuf, aisha, omar];
const NEW_ADULT = {
  client_ref: 'nieuw-1',
  first_name: 'Samir',
  last_name: 'A',
  gender: 'male',
  date_of_birth: '2001-01-20',
  person_type_label: 'Volwassenen',
};

function offerOf(...extras: ExtraOffer[]) {
  return tripOffer('T1', { extras });
}

function heldBy(owners: Array<{ id: string }>, code = 'UP', unitPrice = PRICE) {
  return {
    extrasSelection: [
      {
        extra_code: code,
        name: UPGRADE.name,
        unit_price: unitPrice,
        price_type: 'per_person',
        quantity: owners.length,
        total_price: owners.length * unitPrice,
        max_per_person: 1,
        category: 'hotel_upgrade',
        trip_accommodation_id: 'address',
      },
    ],
    personExtras: owners.map((owner) => ({
      booking_pilgrim_id: owner.id,
      extra_code: code,
      quantity: 1,
      unit_price: unitPrice,
    })),
  };
}

const give = (id: string, quantity = 1, extraCode = 'UP') => ({
  booking_pilgrim_id: id,
  extra_code: extraCode,
  quantity,
});

const codesOf = (pricing: ReturnType<typeof priceAmendment>) =>
  pricing.errors.map((issue) => issue.code);

describe('partialUpgrades', () => {
  const offers = [UPGRADE, OTHER_HOTEL];

  it.each([
    [0, 3, []],
    [3, 3, []],
    [1, 3, [UPGRADE.name]],
    [2, 3, [UPGRADE.name]],
  ])('names the upgrade held %i times with %i persons with a bed', (held, beds, named) => {
    expect(partialUpgrades(offers, [{ code: 'UP', quantity: held }], beds)).toEqual(named);
  });

  it('adds up all lines of one upgrade, as an amendment can leave two prices', () => {
    const lines = [
      { code: 'UP', quantity: 2 },
      { code: 'UP', quantity: 1 },
    ];

    expect(partialUpgrades(offers, lines, 3)).toEqual([]);
  });

  it('leaves a quantity above the beds to the existing overflow check', () => {
    expect(partialUpgrades(offers, [{ code: 'UP', quantity: 4 }], 3)).toEqual([]);
  });

  it('ignores an extra that is no upgrade', () => {
    expect(partialUpgrades(offers, [{ code: 'BAGGAGE23', quantity: 1 }], 3)).toEqual([]);
  });

  it('refuses persons divided over two upgrade hotels of one stay', () => {
    const lines = [
      { code: 'UP', quantity: 2 },
      { code: 'UP2', quantity: 1 },
    ];

    expect(partialUpgrades(offers, lines, 3)).toEqual([UPGRADE.name, OTHER_HOTEL.name]);
  });
});

describe('an amendment that gives the upgrade to part of the persons with a bed', () => {
  const trip = { currentTrip: offerOf(UPGRADE) };

  it('refuses the upgrade for 1 of 3 persons with the sentence of the contract', () => {
    const pricing = priceAmendment(
      booking({ persons: [...adults, noor] }),
      changes({ extras_changes: [give(yusuf.id)] }, trip),
    );

    expect(pricing.errors).toContainEqual({
      code: 'HOTEL_UPGRADE_WHOLE_BOOKING',
      extras: [UPGRADE.name],
    });
    expect(errorText({ code: 'HOTEL_UPGRADE_WHOLE_BOOKING' })).toBe(SENTENCE);
  });

  it('accepts the upgrade for the 3 persons with a bed; the baby without a bed adds nothing', () => {
    const pricing = priceAmendment(
      booking({ persons: [...adults, noor] }),
      changes({ extras_changes: adults.map((adult) => give(adult.id)) }, trip),
    );

    expect(codesOf(pricing)).not.toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
    expect(pricing.amounts.extrasAmount).toBe(3 * PRICE);
  });

  it('refuses a new person with a bed who does not get the upgrade the booking has', () => {
    const pricing = priceAmendment(
      booking({ persons: adults, ...heldBy(adults) }),
      changes({ add: [NEW_ADULT] }, trip),
    );

    expect(codesOf(pricing)).toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
  });

  it('prices the upgrade of a new person today and keeps the price of the others', () => {
    const today = { ...UPGRADE, unit_price: 700 };
    const pricing = priceAmendment(
      booking({ persons: adults, ...heldBy(adults) }),
      changes(
        {
          add: [NEW_ADULT],
          extras_changes: [{ client_ref: 'nieuw-1', extra_code: 'UP', quantity: 1 }],
        },
        { currentTrip: offerOf(today) },
      ),
    );

    expect(codesOf(pricing)).not.toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
    expect(pricing.amounts.extrasAmount).toBe(3 * PRICE + 700);
  });

  it('does not refuse an amendment of a booking that holds the upgrade for everyone', () => {
    const renamed = {
      booking_pilgrim_id: aisha.id,
      first_name: 'Aïsha',
      last_name: 'A',
      gender: 'female',
      date_of_birth: '2000-01-01',
      email: null,
    };
    const pricing = priceAmendment(
      booking({ persons: adults, ...heldBy(adults) }),
      changes({ replace: [renamed] }, trip),
    );

    expect(codesOf(pricing)).not.toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
  });
});

describe('the test plan of card #812 in numbers', () => {
  const child = person(5, ['Layla', 'A'], { person_type_label: 'Kinderen' });
  const kinderen = {
    name: 'Kinderen',
    label_singular: 'Kind',
    active: true,
    price_rule: { kind: 'none' as const },
    room_places: 1,
  };
  const family = [yusuf, aisha, child, noor];
  const trip = { currentTrip: offerOf(UPGRADE) };

  function familyBooking(holders: Array<{ id: string }> = []) {
    const base = booking({ persons: family, ...heldBy(holders) });
    return { ...base, personTypes: [...base.personTypes, kinderen] };
  }

  it('switching it on for 2 adults and a child with a bed, next to a baby, costs 1800', () => {
    const pricing = priceAmendment(
      familyBooking(),
      changes({ extras_changes: [yusuf, aisha, child].map((owner) => give(owner.id)) }, trip),
    );

    expect(codesOf(pricing)).not.toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
    expect(pricing.amounts.extrasAmount).toBe(1800);
  });

  it('adding an adult who gets it costs 600 more for the upgrade', () => {
    const holders = [yusuf, aisha, child];
    const pricing = priceAmendment(
      familyBooking(holders),
      changes(
        {
          add: [{ ...NEW_ADULT, client_ref: 'nieuw-1' }],
          extras_changes: [{ client_ref: 'nieuw-1', extra_code: 'UP', quantity: 1 }],
        },
        trip,
      ),
    );

    expect(codesOf(pricing)).not.toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
    expect(pricing.amounts.extrasAmount).toBe(1800 + PRICE);
  });

  it('adding a baby without a bed to a booking with the upgrade adds no surcharge', () => {
    const holders = [yusuf, aisha, child];
    const pricing = priceAmendment(
      familyBooking(holders),
      changes(
        { add: [{ ...NEW_ADULT, client_ref: 'nieuw-1', person_type_label: "Baby's" }] },
        trip,
      ),
    );

    expect(codesOf(pricing)).not.toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
    expect(pricing.amounts.extrasAmount).toBe(1800);
  });
});

describe('the upgrade of a removed person', () => {
  const trip = { currentTrip: offerOf(UPGRADE) };
  const held = heldBy(adults);

  it('lapses, and the price drops by that person surcharge', () => {
    const pricing = priceAmendment(
      booking({ persons: adults, ...held }),
      changes({ remove: [{ booking_pilgrim_id: omar.id, extras: 'drop' }] }, trip),
    );

    expect(codesOf(pricing)).not.toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
    expect(pricing.amounts.extrasAmount).toBe(2 * PRICE);
  });

  it('lapses also when the other extras of that person are linked to someone else', () => {
    const pricing = priceAmendment(
      booking({ persons: adults, ...held }),
      changes(
        { remove: [{ booking_pilgrim_id: omar.id, extras: 'reassign', reassign_to: aisha.id }] },
        trip,
      ),
    );

    expect(codesOf(pricing)).not.toContain('EXTRA_QUANTITY_EXCEEDED');
    expect(codesOf(pricing)).not.toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
    expect(pricing.amounts.extrasAmount).toBe(2 * PRICE);
    expect(pricing.extraHoldings.find((holding) => holding.ownerKey === aisha.id)?.chunks).toEqual([
      { quantity: 1, unitPrice: PRICE, source: 'booking' },
    ]);
  });

  it('accepts removing the only person without the upgrade, which makes it whole again', () => {
    const partial = [yusuf, aisha];
    const pricing = priceAmendment(
      booking({ persons: adults, ...heldBy(partial) }),
      changes({ remove: [{ booking_pilgrim_id: omar.id, extras: 'drop' }] }, trip),
    );

    expect(codesOf(pricing)).not.toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
  });
});

describe('a trip without the upgrade', () => {
  it('drops the upgrade of everyone without a refusal', () => {
    const pricing = priceAmendment(
      booking({ persons: adults, ...heldBy(adults) }),
      changes(
        { trip_change: { to_trip_id: '00000000-0000-4000-8000-000000000002' } },
        { currentTrip: offerOf(UPGRADE), targetTrip: tripOffer('T2', { extras: [] }) },
      ),
    );

    expect(codesOf(pricing)).not.toContain('HOTEL_UPGRADE_WHOLE_BOOKING');
    expect(pricing.extraHoldings).toEqual([]);
  });
});

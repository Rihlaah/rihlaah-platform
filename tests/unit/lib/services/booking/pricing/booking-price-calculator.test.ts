import { describe, expect, it } from 'vitest';

import { calculateBookingPrice } from '@/lib/services/booking/pricing/booking-price-calculator';
import {
  DEFAULT_PERSON_TYPES,
  normalizePersonType,
  type PersonTypeConfig,
} from '@/lib/types/person-type';

// §8 example config: docs/tickets/CARD_240_PERSON_TYPE_PRICING_PLAN.md
// Volwassen none/1, Kinderen zonder bed fixed 1375/0, Kind met bed discount 125/1, Baby fixed 350/0.
const exampleConfig: PersonTypeConfig[] = [
  normalizePersonType({ name: 'Volwassen', price_rule: { kind: 'none' }, room_places: 1 }),
  normalizePersonType({
    name: 'Kinderen zonder bed',
    price_rule: { kind: 'fixed', amount: 1375 },
    room_places: 0,
  }),
  normalizePersonType({
    name: 'Kind met bed',
    price_rule: { kind: 'discount', amount: 125 },
    room_places: 1,
  }),
  normalizePersonType({
    name: 'Baby',
    price_rule: { kind: 'fixed', amount: 350 },
    room_places: 0,
  }),
];

const exampleTravelers = {
  Volwassen: 2,
  'Kind met bed': 1,
  'Kinderen zonder bed': 1,
  Baby: 1,
};

describe('calculateBookingPrice (§8 example)', () => {
  it("matches the plan's worked example exactly, including the 25% deposit", () => {
    const result = calculateBookingPrice({
      roomLines: [
        { quantity: 2, pricePerPerson: 1925 }, // 2-persoons
        { quantity: 1, pricePerPerson: 2675 }, // 1-persoons
      ],
      extraLines: [],
      travelers: exampleTravelers,
      personTypes: exampleConfig,
      depositEnabled: true,
      depositPercentage: 25,
    });

    expect(result).toEqual({
      roomsAmount: 6525,
      personsAmount: 1725,
      personsDiscountAmount: 125,
      extrasAmount: 0,
      totalAmount: 8125,
      depositAmount: 2031.25,
    });
  });
});

describe('legacy regression: DEFAULT_PERSON_TYPES, no deposit', () => {
  it('reproduces a rooms-only total with no person amounts (2 adults + 1 child + 1 baby)', () => {
    const result = calculateBookingPrice({
      roomLines: [{ quantity: 3, pricePerPerson: 1925 }],
      extraLines: [],
      travelers: { Volwassenen: 2, Kinderen: 1, "Baby's": 1 },
      personTypes: DEFAULT_PERSON_TYPES,
      depositEnabled: false,
      depositPercentage: 0,
    });

    expect(result).toEqual({
      roomsAmount: 5775,
      personsAmount: 0,
      personsDiscountAmount: 0,
      extrasAmount: 0,
      totalAmount: 5775,
      depositAmount: 0,
    });
  });
});

describe('extras and promo discount', () => {
  it('adds per_person and per_booking extras and subtracts the promo discount', () => {
    const result = calculateBookingPrice({
      roomLines: [{ quantity: 1, pricePerPerson: 1500 }],
      extraLines: [
        { quantity: 2, unitPrice: 50, priceType: 'per_person' },
        { quantity: 1, unitPrice: 200, priceType: 'per_booking' },
      ],
      travelers: { Volwassenen: 1 },
      personTypes: DEFAULT_PERSON_TYPES,
      promoDiscount: 100,
      depositEnabled: false,
      depositPercentage: 0,
    });

    // rooms 1500 + extras (100 + 200) - promo 100 = 1700
    expect(result).toMatchObject({ extrasAmount: 300, totalAmount: 1700 });
  });

  it('charges nothing for a per_booking extra with a count of 0', () => {
    const result = calculateBookingPrice({
      roomLines: [],
      extraLines: [{ quantity: 0, unitPrice: 200, priceType: 'per_booking' }],
      travelers: {},
      personTypes: DEFAULT_PERSON_TYPES,
      depositEnabled: false,
      depositPercentage: 0,
    });

    expect(result.extrasAmount).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';

import {
  computePersonsAmount,
  computePersonsDiscount,
} from '@/lib/services/booking/pricing/person-amounts';
import {
  DEFAULT_PERSON_TYPES,
  normalizePersonType,
  type PersonTypeConfig,
} from '@/lib/types/person-type';

// §8 example config: docs/tickets/CARD_240_PERSON_TYPE_PRICING_PLAN.md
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
  normalizePersonType({ name: 'Baby', price_rule: { kind: 'fixed', amount: 350 }, room_places: 0 }),
];

const exampleTravelers = {
  Volwassen: 2,
  'Kind met bed': 1,
  'Kinderen zonder bed': 1,
  Baby: 1,
};

const EXPECTED_PERSONS_AMOUNT = 1725; // 1 x 1375 (Kinderen zonder bed) + 1 x 350 (Baby)
const EXPECTED_PERSONS_DISCOUNT = 125; // 1 x 125 (Kind met bed)

describe('computePersonsAmount (§8 example)', () => {
  it('sums count times amount for fixed-rule person types (1375 + 350)', () => {
    expect(computePersonsAmount(exampleTravelers, exampleConfig)).toBe(EXPECTED_PERSONS_AMOUNT);
  });
});

describe('computePersonsDiscount (§8 example)', () => {
  it('sums count times amount for discount-rule person types', () => {
    expect(computePersonsDiscount(exampleTravelers, exampleConfig)).toBe(EXPECTED_PERSONS_DISCOUNT);
  });
});

describe('legacy regression: DEFAULT_PERSON_TYPES', () => {
  const travelers = { Volwassenen: 2, Kinderen: 1, "Baby's": 1 };

  it('has no fixed or discount amounts (every type is none)', () => {
    expect(computePersonsAmount(travelers, DEFAULT_PERSON_TYPES)).toBe(0);
    expect(computePersonsDiscount(travelers, DEFAULT_PERSON_TYPES)).toBe(0);
  });
});

describe('unknown traveler names', () => {
  it('contributes nothing (unknown defaults to none)', () => {
    const travelers = { Mystery: 3 };
    expect(computePersonsAmount(travelers, exampleConfig)).toBe(0);
    expect(computePersonsDiscount(travelers, exampleConfig)).toBe(0);
  });
});

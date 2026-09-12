import { describe, expect, it } from 'vitest';

import { buildPersonTypeLines } from '@/lib/services/booking/pricing/person-type-lines';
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
    label_singular: 'Kind zonder bed',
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

describe('buildPersonTypeLines (§8 example)', () => {
  it('builds fixed lines (positive) then discount lines (negative), skipping none types', () => {
    expect(buildPersonTypeLines(exampleTravelers, exampleConfig)).toEqual([
      { label: 'Kind zonder bed', quantity: 1, unitAmount: 1375, lineTotal: 1375, kind: 'fixed' },
      { label: 'Baby', quantity: 1, unitAmount: 350, lineTotal: 350, kind: 'fixed' },
      { label: 'Kind met bed', quantity: 1, unitAmount: 125, lineTotal: -125, kind: 'discount' },
    ]);
  });

  it('falls back to name when label_singular is absent', () => {
    const lines = buildPersonTypeLines(exampleTravelers, exampleConfig);
    expect(lines.find((line) => line.label === 'Kind met bed')).toBeDefined();
  });
});

describe('legacy regression: DEFAULT_PERSON_TYPES', () => {
  it('produces no lines when every person type is a none rule', () => {
    const travelers = { Volwassenen: 2, Kinderen: 1, "Baby's": 1 };
    expect(buildPersonTypeLines(travelers, DEFAULT_PERSON_TYPES)).toEqual([]);
  });
});

describe('zero-count person types', () => {
  it('omits a fixed or discount person type with a booked count of 0', () => {
    const travelers = { Volwassen: 2 };
    expect(buildPersonTypeLines(travelers, exampleConfig)).toEqual([]);
  });
});

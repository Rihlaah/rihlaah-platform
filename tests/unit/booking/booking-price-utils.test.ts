import { describe, expect, it } from 'vitest';

import { DEFAULT_PERSON_TYPES, type PersonTypeConfig } from '@/lib/types/person-type';

import {
  buildUniqueExtrasMap,
  calculateBookingPrices,
  calculateExtraPrice,
  calculateExtrasTotal,
  calculateRoomsTotal,
  type ExtraItem,
  type RoomTypeItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

// TC-BOOK-004: room + extras price calculation, including per_person vs
// per_booking pricing and the extras dedup-by-code map.

describe('calculateRoomsTotal', () => {
  const roomtypes: RoomTypeItem[] = [
    { id: 'room-1', price_per_person: 1500 },
    { id: 'room-2', price_per_person: 1200 },
  ];

  it('sums quantity times price per person across selected room types', () => {
    const selectedRooms = { 'room-1': 2, 'room-2': 1 };
    expect(calculateRoomsTotal(selectedRooms, roomtypes)).toBe(4200);
  });

  it('ignores a selected room id that no longer exists in roomtypes', () => {
    expect(calculateRoomsTotal({ 'room-unknown': 3 }, roomtypes)).toBe(0);
  });
});

describe('calculateExtraPrice', () => {
  it('multiplies price_per_person by the person count for per_person extras', () => {
    const extra: ExtraItem = { price_per_person: 50, price_type: 'per_person' };
    expect(calculateExtraPrice(extra, 3)).toBe(150);
  });

  it('charges a flat unit_price once for per_booking extras when count > 0', () => {
    const extra: ExtraItem = { unit_price: 200, price_type: 'per_booking' };
    expect(calculateExtraPrice(extra, 1)).toBe(200);
    expect(calculateExtraPrice(extra, 5)).toBe(200);
  });

  it('charges nothing for a per_booking extra with a count of 0', () => {
    const extra: ExtraItem = { unit_price: 200, price_type: 'per_booking' };
    expect(calculateExtraPrice(extra, 0)).toBe(0);
  });
});

describe('buildUniqueExtrasMap', () => {
  it('deduplicates extras that share the same code, keeping the first occurrence', () => {
    const extras: ExtraItem[] = [
      { code: 'lunch', name: 'Lunch A', is_active: true },
      { code: 'lunch', name: 'Lunch B (duplicate code)', is_active: true },
      { code: 'dinner', name: 'Dinner', is_active: true },
    ];

    const unique = buildUniqueExtrasMap(extras);

    expect(unique).toHaveLength(2);
    expect(unique.find((u) => u.extra.code === 'lunch')?.extra.name).toBe('Lunch A');
  });

  it('skips extras marked is_active: false', () => {
    const extras: ExtraItem[] = [
      { code: 'lunch', is_active: true },
      { code: 'inactive-extra', is_active: false },
    ];

    const unique = buildUniqueExtrasMap(extras);

    expect(unique).toHaveLength(1);
    expect(unique[0].extra.code).toBe('lunch');
  });
});

describe('calculateExtrasTotal', () => {
  it('sums per_person and per_booking extras selected by their extra-<index>- key', () => {
    const extras: ExtraItem[] = [
      { code: 'lunch', price_per_person: 50, price_type: 'per_person', is_active: true },
      { code: 'transfer', unit_price: 200, price_type: 'per_booking', is_active: true },
    ];
    const selectedExtras = { 'extra-0-lunch': 2, 'extra-1-transfer': 1 };

    expect(calculateExtrasTotal(selectedExtras, extras)).toBe(300);
  });
});

describe('calculateBookingPrices', () => {
  const roomtypes: RoomTypeItem[] = [{ id: 'room-1', price_per_person: 1500 }];

  it('returns discount = 0 when there are no person-type discount rules', () => {
    const result = calculateBookingPrices({
      selectedRooms: { 'room-1': 1 },
      selectedExtras: {},
      roomtypes,
      extras: [],
    });

    expect(result.discount).toBe(0);
    expect(result.subTotal).toBe(1500);
    expect(result.total).toBe(1500);
  });

  // Card #240 follow-up: CelebrityHolidaysHadjBookingPage.tsx and BookingSummary.tsx
  // both feed `subTotal - discount` (not the gross subTotal) into the
  // discount-code validation base (min-amount/percentage promo math). With
  // no person-type discount that base is unchanged from subTotal.
  it('the discount-code validation base (subTotal - discount) equals subTotal with no person discount', () => {
    const result = calculateBookingPrices({
      selectedRooms: { 'room-1': 1 },
      selectedExtras: {},
      roomtypes,
      extras: [],
    });

    expect(result.subTotal - result.discount).toBe(result.subTotal);
  });

  it('adds the extras total on top of the rooms total', () => {
    const extras: ExtraItem[] = [
      { code: 'lunch', price_per_person: 50, price_type: 'per_person', is_active: true },
    ];
    const result = calculateBookingPrices({
      selectedRooms: { 'room-1': 2 },
      selectedExtras: { 'extra-0-lunch': 2 },
      roomtypes,
      extras,
    });

    expect(result.subTotal).toBe(3100); // 2 * 1500 + 2 * 50
    expect(result.total).toBe(3100);
  });

  it('leaves the totals unchanged for the legacy config (every rule "none")', () => {
    const result = calculateBookingPrices({
      selectedRooms: { 'room-1': 3 },
      selectedExtras: {},
      roomtypes,
      extras: [],
      travelers: { Volwassenen: 2, Kinderen: 1, "Baby's": 1 },
      personTypes: DEFAULT_PERSON_TYPES,
    });

    expect(result.personsAmount).toBe(0);
    expect(result.personsDiscountAmount).toBe(0);
    expect(result.discount).toBe(0);
    expect(result.subTotal).toBe(4500);
    expect(result.total).toBe(4500);
  });
});

// Card #240 §8: Volwassen none/1, "Kinderen zonder bed" fixed 1375/0,
// "Kind met bed" discount 125/1, Baby fixed 350/0 — 2 adults + 1 child with
// a bed + 1 child without + 1 baby in a 2-persoons x2 and 1-persoons x1.
describe('calculateBookingPrices with price rules (card #240 §8)', () => {
  const personTypes: PersonTypeConfig[] = [
    { name: 'Volwassen', active: true, price_rule: { kind: 'none' }, room_places: 1 },
    {
      name: 'Kinderen zonder bed',
      active: true,
      price_rule: { kind: 'fixed', amount: 1375 },
      room_places: 0,
    },
    {
      name: 'Kind met bed',
      active: true,
      price_rule: { kind: 'discount', amount: 125 },
      room_places: 1,
    },
    { name: 'Baby', active: true, price_rule: { kind: 'fixed', amount: 350 }, room_places: 0 },
  ];

  const roomtypes: RoomTypeItem[] = [
    { id: 'single', room_type: '1-persoons', price_per_person: 2675, places: 1 },
    { id: 'double', room_type: '2-persoons', price_per_person: 1925, places: 2 },
  ];

  const travelers = {
    Volwassen: 2,
    'Kind met bed': 1,
    'Kinderen zonder bed': 1,
    Baby: 1,
  };

  it('splits the totals into rooms, person charges and person discounts', () => {
    const result = calculateBookingPrices({
      selectedRooms: { double: 2, single: 1 },
      selectedExtras: {},
      roomtypes,
      extras: [],
      travelers,
      personTypes,
    });

    expect(result.roomsAmount).toBe(6525);
    expect(result.personsAmount).toBe(1725);
    expect(result.personsDiscountAmount).toBe(125);
    expect(result.total).toBe(8125);
  });

  // Subtotaal is gross of the person discount (rooms + fixed person charges,
  // no extras here); Korting carries the discount; Totaal is unchanged.
  it('splits subTotal (gross) and discount (Korting) so subTotal - discount = total', () => {
    const result = calculateBookingPrices({
      selectedRooms: { double: 2, single: 1 },
      selectedExtras: {},
      roomtypes,
      extras: [],
      travelers,
      personTypes,
    });

    expect(result.subTotal).toBe(8250); // 6525 rooms + 1725 fixed person charges
    expect(result.discount).toBe(125);
    expect(result.total).toBe(8125);
  });

  // Card #240 follow-up: the discount-code validation base CelebrityHolidaysHadjBookingPage.tsx
  // and BookingSummary.tsx pass to useDiscountValidation is subTotal - discount
  // (the amount due BEFORE any promo code), not the gross subTotal -- so a
  // "Kind met bed" person discount doesn't loosen the promo's minimum-amount
  // or percentage math.
  it('the discount-code validation base (subTotal - discount) excludes person-type discounts', () => {
    const result = calculateBookingPrices({
      selectedRooms: { double: 2, single: 1 },
      selectedExtras: {},
      roomtypes,
      extras: [],
      travelers,
      personTypes,
    });

    expect(result.subTotal - result.discount).toBe(8125);
  });

  it('adds extras on top of the person charges', () => {
    const extras: ExtraItem[] = [
      { code: 'lunch', price_per_person: 50, price_type: 'per_person', is_active: true },
    ];

    const result = calculateBookingPrices({
      selectedRooms: { double: 2, single: 1 },
      selectedExtras: { 'extra-0-lunch': 2 },
      roomtypes,
      extras,
      travelers,
      personTypes,
    });

    expect(result.extrasAmount).toBe(100);
    expect(result.subTotal).toBe(8350);
    expect(result.discount).toBe(125);
    expect(result.total).toBe(8225);
  });
});

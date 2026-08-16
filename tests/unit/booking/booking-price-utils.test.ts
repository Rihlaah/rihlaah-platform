import { describe, expect, it } from 'vitest';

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

  it('always returns discount = 0 (discounts are computed server-side)', () => {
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
});

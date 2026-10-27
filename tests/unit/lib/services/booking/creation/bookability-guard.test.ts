import { describe, expect, it } from 'vitest';

import {
  assertCurrencyIsEuro,
  assertRoomsBookable,
  assertTripBookable,
} from '@/lib/services/booking/creation/bookability-guard';

import type { RoomTypeCount } from '@/lib/services/booking/booking-types';

function codeOf(check: () => void): string | null {
  try {
    check();
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'UNEXPECTED';
  }
}

const BOOKABLE = { enable_booking_url: true, trip_is_bookable: true, is_sold_out: false };

function room(isBookable: boolean | undefined): RoomTypeCount {
  return { id: 'rtc', is_bookable: isBookable } as RoomTypeCount;
}

describe('assertCurrencyIsEuro (card #297, PLAT-220)', () => {
  it.each([undefined, null, 'eur', 'EUR'])('accepts %s', (currency) => {
    expect(codeOf(() => assertCurrencyIsEuro(currency))).toBeNull();
  });

  it.each(['usd', '', 'gbp'])('refuses %s with INVALID_CURRENCY', (currency) => {
    expect(codeOf(() => assertCurrencyIsEuro(currency))).toBe('INVALID_CURRENCY');
  });
});

describe('assertTripBookable (card #297, PLAT-325)', () => {
  it('accepts a bookable trip that is not sold out', () => {
    expect(codeOf(() => assertTripBookable(BOOKABLE))).toBeNull();
  });

  it.each([
    ['no settings row', null],
    ['booking URL off', { ...BOOKABLE, enable_booking_url: false }],
    ['trip not bookable', { ...BOOKABLE, trip_is_bookable: false }],
  ])('refuses %s with TRIP_NOT_BOOKABLE', (_label, trip) => {
    expect(codeOf(() => assertTripBookable(trip))).toBe('TRIP_NOT_BOOKABLE');
  });

  it('refuses a sold-out trip with TRIP_SOLD_OUT', () => {
    expect(codeOf(() => assertTripBookable({ ...BOOKABLE, is_sold_out: true }))).toBe(
      'TRIP_SOLD_OUT',
    );
  });
});

describe('assertRoomsBookable (card #297, PLAT-325)', () => {
  it('accepts bookable rooms and rooms without the flag', () => {
    expect(codeOf(() => assertRoomsBookable([room(true), room(undefined)]))).toBeNull();
  });

  it('refuses a room type switched off with ROOM_NOT_BOOKABLE', () => {
    expect(codeOf(() => assertRoomsBookable([room(true), room(false)]))).toBe('ROOM_NOT_BOOKABLE');
  });
});

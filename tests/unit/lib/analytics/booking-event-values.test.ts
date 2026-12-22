import { describe, expect, it } from 'vitest';

import {
  amountPaidNow,
  buildCommonEventParams,
  buildTripEventValues,
  lowestRoomPrice,
  tripItemCategories,
  tripItemCategory,
} from '@/lib/analytics/booking-event-values';

const CHEAPEST = 1999;
const DEPOSIT = 300;
const ONLY_PRICED = 700;

describe('tripItemCategory', () => {
  it.each([
    ['2026-11-30', 'November'],
    ['2026-12-01', 'December'],
    ['2027-01-15T10:00:00Z', 'Januari'],
    ['2027-03-02', 'Maart'],
  ])('maps %s to %s', (startDate, expected) => {
    expect(tripItemCategory(startDate)).toBe(expected);
  });

  it.each([null, undefined, '', 'not-a-date', '2026-13-01'])(
    'returns undefined for %s',
    (value) => {
      expect(tripItemCategory(value)).toBeUndefined();
    },
  );
});

describe('tripItemCategories', () => {
  it('prefers the GA4 label and picks up the package label', () => {
    expect(
      tripItemCategories('2027-01-01', [
        { label: '  ga4   CATEGORIE ', value: 'Hadj' },
        { label: 'Maand', value: 'Januari / Ramadan' },
        { label: 'Pakket', value: 'Budgetpakketten januari' },
      ]),
    ).toEqual({ category: 'Hadj', category2: 'Budgetpakketten januari' });
  });

  it('falls back to Maand, then the Dutch start month', () => {
    expect(
      tripItemCategories('2027-01-01', [
        { label: 'GA4 categorie', value: '  ' },
        { label: 'MAAND', value: 'Februari / Ramadan' },
      ]),
    ).toEqual({ category: 'Februari / Ramadan' });
    expect(tripItemCategories('2027-01-01', [{ label: 'Pakket', value: ' ' }])).toEqual({
      category: 'Januari',
    });
  });
});

describe('lowestRoomPrice', () => {
  it('returns the cheapest bookable price', () => {
    expect(
      lowestRoomPrice([
        { price_per_person: 2500 },
        { price_per_person: CHEAPEST, is_bookable: true },
        { price_per_person: 900, is_bookable: false },
      ]),
    ).toBe(CHEAPEST);
  });

  it('ignores missing and zero prices', () => {
    expect(lowestRoomPrice([{}, { price_per_person: 0 }, { price_per_person: ONLY_PRICED }])).toBe(
      ONLY_PRICED,
    );
  });

  it('returns undefined without priced bookable rooms', () => {
    expect(lowestRoomPrice([])).toBeUndefined();
    expect(lowestRoomPrice(undefined)).toBeUndefined();
    expect(lowestRoomPrice([{ price_per_person: 5, is_bookable: false }])).toBeUndefined();
  });
});

describe('amountPaidNow', () => {
  it('is the deposit for a deposit booking', () => {
    expect(
      amountPaidNow({ paymentMethod: 'deposit', depositAmount: DEPOSIT, totalAmount: 1000 }),
    ).toBe(DEPOSIT);
  });

  it.each(['full', 'cash', null])('is the total for %s bookings', (paymentMethod) => {
    expect(amountPaidNow({ paymentMethod, depositAmount: DEPOSIT, totalAmount: 1000 })).toBe(1000);
  });

  it('falls back to 0 when the amount is unknown', () => {
    expect(amountPaidNow({ paymentMethod: 'deposit', depositAmount: null, totalAmount: 5 })).toBe(
      0,
    );
  });
});

describe('buildCommonEventParams', () => {
  it('builds the PixelYourSite-style common parameters', () => {
    expect(
      buildCommonEventParams({
        title: 'Hadj 2026',
        host: 'book.example.nl',
        pathname: '/book/ch/hadj',
      }),
    ).toEqual({
      page_title: 'Hadj 2026',
      event_url: 'book.example.nl/book/ch/hadj',
      user_role: 'guest',
      post_type: 'product',
      plugin: 'Rihlaah',
    });
  });
});

describe('buildTripEventValues', () => {
  it('combines the start date and the from price', () => {
    expect(
      buildTripEventValues({
        startDate: '2026-12-10',
        roomtypes: [{ price_per_person: 2000 }, { price_per_person: 1500 }],
      }),
    ).toEqual({ tripStartDate: '2026-12-10', fromPrice: 1500 });
  });
});

import { describe, expect, it } from 'vitest';

import {
  assertCurrencyIsEuro,
  assertRoomsBookable,
  assertTripBookable,
  buildBookabilityContext,
} from '@/lib/services/booking/creation/bookability-guard';

import type { RoomTypeCount } from '@/lib/services/booking/booking-types';
import type { BookingSettings } from '@/lib/services/booking/creation/booking-settings';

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

  // Card #563 (PLAT-034): a trip that departs today or departed earlier
  // (Amsterdam date) is closed, whatever the organizer's switches say.
  const NOW = new Date('2026-10-27T23:30:00Z'); // 2026-10-28 in Amsterdam

  it.each([
    ['departed yesterday', '2026-10-27'],
    ['departs today', '2026-10-28'],
  ])('refuses a trip that %s with TRIP_NOT_BOOKABLE', (_label, startDate) => {
    expect(codeOf(() => assertTripBookable({ ...BOOKABLE, start_date: startDate }, NOW))).toBe(
      'TRIP_NOT_BOOKABLE',
    );
  });

  it('accepts a trip that departs tomorrow', () => {
    expect(
      codeOf(() => assertTripBookable({ ...BOOKABLE, start_date: '2026-10-29' }, NOW)),
    ).toBeNull();
  });

  it('refuses a Hajj trip with TRIP_NOT_BOOKABLE (card #766)', () => {
    expect(codeOf(() => assertTripBookable({ ...BOOKABLE, type: 'hajj' }))).toBe(
      'TRIP_NOT_BOOKABLE',
    );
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

describe('buildBookabilityContext (load-gate PR 8)', () => {
  const ORGANIZATION = { payment_processor: 'stripe', stripe_account_id: 'acct_1' };

  function build(
    organization: Record<string, unknown> | null,
    trip: Record<string, unknown> | null,
  ) {
    return buildBookabilityContext({
      settings: { organization, trip } as BookingSettings,
      trip: { start_date: '2027-01-10', type: 'umrah' },
      organization: ORGANIZATION,
    });
  }

  it('takes the trip flags and the verified start date and type', () => {
    const context = build(null, { ...BOOKABLE, payment_providers: null });

    expect(context.trip).toEqual({ ...BOOKABLE, start_date: '2027-01-10', type: 'umrah' });
    expect(context.organization).toBe(ORGANIZATION);
  });

  it('has no trip bookability without a trip settings row', () => {
    expect(build(null, null).trip).toBeNull();
  });

  it.each([
    ['the trip override', { cash: true }, { cash: true }],
    ['the organization default without a trip override', null, { ideal: true }],
  ])('offers the payment providers of %s', (_label, tripProviders, expected) => {
    const context = build(
      { payment_providers_default: { ideal: true } },
      { ...BOOKABLE, payment_providers: tripProviders },
    );

    expect(context.configuredProviders).toEqual(expected);
  });

  it('offers no providers without any configuration', () => {
    expect(build(null, null).configuredProviders).toEqual({});
  });
});

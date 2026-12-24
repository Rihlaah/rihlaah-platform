import { describe, expect, it } from 'vitest';

import { isPaymentLinkUnpayable } from '@/lib/booking-amendment/amendment-payment-link';
import { buildApplyRequest } from '@/lib/booking-amendment/amendment-wizard-request';

import { context, options, person, run, TRIP2 } from './amendment-wizard-fixtures';

// Card #814. The current trip starts on 2027-01-29, the new trip on 2026-12-30.
const BEFORE_BOTH = new Date('2026-12-01T10:00:00Z');
const BETWEEN = new Date('2027-01-05T10:00:00Z');
const DEPARTURE_DAY = new Date('2027-01-29T10:00:00Z');

const persons = [person(1, ['Yassin', 'Bakkali'], { type: 'main' })];
const base = (bookingStatus: string) => options({ persons, bookingStatus });
const moved = run({ type: 'selectTrip', tripId: TRIP2 });

describe('isPaymentLinkUnpayable', () => {
  it.each([
    ['pending', BEFORE_BOTH, false],
    ['pending', DEPARTURE_DAY, true],
    ['confirmed', DEPARTURE_DAY, false],
  ])('%s booking at %s: %s', (status, now, expected) => {
    expect(isPaymentLinkUnpayable(run(), context(base(status)), now)).toBe(expected);
  });

  it('looks at the new trip on a trip change', () => {
    const target = options({ persons, offerTrip: TRIP2 });
    expect(isPaymentLinkUnpayable(moved, context(base('pending'), target), BETWEEN)).toBe(true);
    expect(isPaymentLinkUnpayable(run(), context(base('pending')), BETWEEN)).toBe(false);
  });
});

describe('buildApplyRequest', () => {
  const preview = { expected_total: 100, balance_after: 100, credit_after: 0 };
  const departed = (status: string) => {
    const booking = base(status);
    const trip = { ...booking.current_trip, start_date: '2020-01-01' };
    return context({ ...booking, current_trip: trip, offer_trip: trip });
  };

  it.each([
    ['pending', false],
    ['confirmed', true],
  ])('%s booking on a departed trip: send_payment_link %s', (status, expected) => {
    const request = buildApplyRequest({ state: run(), context: departed(status), preview });
    expect(request?.send_payment_link).toBe(expected);
  });
});

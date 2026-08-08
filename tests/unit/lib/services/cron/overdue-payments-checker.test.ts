import { describe, expect, it } from 'vitest';

import {
  type BookingPayment,
  calculateOutstandingBalance,
  isPaymentSuccessful,
  type OverdueBooking,
} from '@/lib/services/cron/overdue-payments-checker';

// ── Fixture builders ─────────────────────────────────────────────────────────
// isPaymentSuccessful / calculateOutstandingBalance are pure functions (no
// Supabase, no network), so fixtures are plain object literals shaped like
// the module's exported BookingPayment / OverdueBooking interfaces.

function buildPayment(overrides: Partial<BookingPayment> = {}): BookingPayment {
  return {
    id: 'payment-1',
    amount: 100,
    stripe_status: 'paid',
    payment_type: 'full',
    ...overrides,
  };
}

function buildBooking(overrides: Partial<OverdueBooking> = {}): OverdueBooking {
  return {
    id: 'booking-1',
    booking_number: 'RH-1001',
    total_amount: 1000,
    organization_id: 'org-1',
    trip_id: 'trip-1',
    trip: { id: 'trip-1', start_date: '2026-08-15' },
    booking_payments: [],
    ...overrides,
  };
}

describe('isPaymentSuccessful', () => {
  it('counts a payment with stripe_status "paid"', () => {
    expect(isPaymentSuccessful(buildPayment({ stripe_status: 'paid' }))).toBe(true);
  });

  it('counts a payment with stripe_status "succeeded"', () => {
    expect(isPaymentSuccessful(buildPayment({ stripe_status: 'succeeded' }))).toBe(true);
  });

  it('does not count a payment with stripe_status "pending"', () => {
    expect(isPaymentSuccessful(buildPayment({ stripe_status: 'pending' }))).toBe(false);
  });

  it('counts a cash row that was written with stripe_status "paid"', () => {
    expect(
      isPaymentSuccessful(
        buildPayment({ stripe_status: 'paid', payment_type: 'full', amount: 250 }),
      ),
    ).toBe(true);
  });

  it('does not count an imported row with a NULL stripe_status', () => {
    expect(isPaymentSuccessful(buildPayment({ stripe_status: null }))).toBe(false);
  });

  it('does not count a refund row even when the stripe_status is successful', () => {
    expect(
      isPaymentSuccessful(
        buildPayment({ stripe_status: 'paid', payment_type: 'refund', amount: -50 }),
      ),
    ).toBe(false);
  });

  it('does not count a zero-amount row', () => {
    expect(isPaymentSuccessful(buildPayment({ amount: 0 }))).toBe(false);
  });

  it('does not count a negative-amount row', () => {
    expect(isPaymentSuccessful(buildPayment({ amount: -100 }))).toBe(false);
  });

  it('defaults to deny when both stripe_status and payment_type are NULL', () => {
    expect(isPaymentSuccessful(buildPayment({ stripe_status: null, payment_type: null }))).toBe(
      false,
    );
  });
});

describe('calculateOutstandingBalance', () => {
  it('returns zero for a fully-paid booking (no overdue-payment alert path)', () => {
    const booking = buildBooking({
      total_amount: 1000,
      booking_payments: [buildPayment({ id: 'p1', amount: 1000, stripe_status: 'paid' })],
    });

    expect(calculateOutstandingBalance(booking)).toBe(0);
  });

  it('returns the remaining balance for a partly-paid booking (overdue-payment alert path)', () => {
    const totalAmount = 1000;
    const paidAmount = 400;
    const expectedOutstandingBalance = totalAmount - paidAmount;
    const booking = buildBooking({
      total_amount: totalAmount,
      booking_payments: [buildPayment({ id: 'p1', amount: paidAmount, stripe_status: 'paid' })],
    });

    expect(calculateOutstandingBalance(booking)).toBe(expectedOutstandingBalance);
  });

  it('ignores a NULL-status imported payment row, leaving the full amount outstanding', () => {
    const booking = buildBooking({
      total_amount: 1000,
      booking_payments: [buildPayment({ id: 'p1', amount: 1000, stripe_status: null })],
    });

    expect(calculateOutstandingBalance(booking)).toBe(1000);
  });

  it('excludes a refund row from the paid total', () => {
    const booking = buildBooking({
      total_amount: 1000,
      booking_payments: [
        buildPayment({ id: 'p1', amount: 1000, stripe_status: 'paid', payment_type: 'full' }),
        buildPayment({
          id: 'p2',
          amount: -200,
          stripe_status: 'paid',
          payment_type: 'refund',
        }),
      ],
    });

    // The refund row is excluded entirely rather than netted off the total.
    expect(calculateOutstandingBalance(booking)).toBe(0);
  });
});

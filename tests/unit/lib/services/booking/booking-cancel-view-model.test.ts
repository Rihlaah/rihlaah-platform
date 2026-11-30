import { describe, expect, it } from 'vitest';

import {
  buildTripPackageDescription,
  resolveAmountDue,
  resolvePaymentProviders,
  resolveRoomTypeLabel,
} from '@/lib/services/booking/booking-cancel-view-model';

// Card #270: pure view-model builders for the CH (celebrity-holidays-hadj) booking-failed
// retry page's order-summary card — kept separate from BookingCancelPage.tsx
// so the trip/room/amount composition is unit-testable without rendering the
// Next.js page.
const TOTAL_AMOUNT = 1350;
const DEPOSIT_AMOUNT = 300;

describe('resolveAmountDue', () => {
  it('returns total_amount for a full payment', () => {
    expect(
      resolveAmountDue({
        payment_method: 'full',
        total_amount: TOTAL_AMOUNT,
        deposit_amount: null,
      }),
    ).toBe(TOTAL_AMOUNT);
  });

  it('returns deposit_amount for a deposit payment', () => {
    expect(
      resolveAmountDue({
        payment_method: 'deposit',
        total_amount: TOTAL_AMOUNT,
        deposit_amount: DEPOSIT_AMOUNT,
      }),
    ).toBe(DEPOSIT_AMOUNT);
  });

  it('falls back to total_amount when payment_method is deposit but no deposit_amount is set', () => {
    expect(
      resolveAmountDue({
        payment_method: 'deposit',
        total_amount: TOTAL_AMOUNT,
        deposit_amount: null,
      }),
    ).toBe(TOTAL_AMOUNT);
  });
});

describe('resolveRoomTypeLabel', () => {
  it('returns the first room selection label', () => {
    expect(
      resolveRoomTypeLabel([
        { room_type_label: 'Budget pakket', quantity: 1 },
        { room_type_label: 'Comfort pakket', quantity: 2 },
      ]),
    ).toBe('Budget pakket');
  });

  it('returns an empty string for an empty or missing selection', () => {
    expect(resolveRoomTypeLabel([])).toBe('');
    expect(resolveRoomTypeLabel(null)).toBe('');
  });
});

describe('buildTripPackageDescription', () => {
  it('composes trip name, duration, room label and date range', () => {
    // Reference screenshot (card #270): "Umrah Zomer 2025 (9 Dagen): BUDGET
    // PAKKET - 3 Augustus t/m 11 Augustus" — capitalized month, no year (the
    // trip name already carries the year).
    const description = buildTripPackageDescription({
      tripName: 'Umrah Zomer 2025',
      startDate: '2025-08-03',
      endDate: '2025-08-11',
      roomTypeLabel: 'BUDGET PAKKET',
    });

    expect(description).toBe(
      'Umrah Zomer 2025 (9 Dagen): BUDGET PAKKET - 3 Augustus t/m 11 Augustus',
    );
  });

  it('omits the room label segment when there is no room type', () => {
    const description = buildTripPackageDescription({
      tripName: 'Umrah Zomer 2025',
      startDate: '2025-08-03',
      endDate: '2025-08-11',
      roomTypeLabel: '',
    });

    expect(description).toBe('Umrah Zomer 2025 (9 Dagen) - 3 Augustus t/m 11 Augustus');
  });
});

describe('resolvePaymentProviders', () => {
  it('prefers the trip-level override over the org default', () => {
    expect(resolvePaymentProviders({ ideal: true }, { ideal: false, bancontact: true })).toEqual({
      ideal: true,
    });
  });

  it('falls back to the org default when there is no trip override', () => {
    expect(resolvePaymentProviders(null, { bancontact: true })).toEqual({ bancontact: true });
  });

  it('returns an empty object when neither is set', () => {
    expect(resolvePaymentProviders(null, null)).toEqual({});
  });
});

describe('resolveAmountDue with booking_balance', () => {
  const OPEN_PART = 400;
  const DEPOSIT = 250;
  const CREDIT = -50;
  const booking = { payment_method: 'full', total_amount: 1000, deposit_amount: null };

  it('never charges more than the open balance', () => {
    expect(resolveAmountDue(booking, { balance: OPEN_PART })).toBe(OPEN_PART);
  });

  it('charges nothing when settled or in credit', () => {
    expect(resolveAmountDue(booking, { balance: 0 })).toBe(0);
    expect(resolveAmountDue(booking, { balance: CREDIT })).toBe(0);
  });

  it('keeps the deposit when that is smaller than the open balance', () => {
    const deposit = { payment_method: 'deposit', total_amount: 1000, deposit_amount: DEPOSIT };
    expect(resolveAmountDue(deposit, { balance: 1000 })).toBe(DEPOSIT);
  });
});

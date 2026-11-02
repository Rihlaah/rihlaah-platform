// Pure view-model builders for the CH (celebrity-holidays-hadj) booking-failed retry
// page's order-summary card (card #270). Kept free of Supabase/Next.js so
// the trip/room/amount composition is unit-testable without rendering the
// page; BookingCancelPage.tsx owns the data fetching and wires these in.

import { parseDateOnly } from '@/lib/utils/date-time';

export interface AmountDueInput {
  payment_method: string;
  total_amount: number;
  deposit_amount: number | null;
}

// Mirrors booking-checkout-service.ts's resolvePaymentAmount: the amount a
// retry would actually charge is the deposit only when the booking was
// started as a deposit payment AND a deposit_amount was recorded.
export function resolveAmountDue(booking: AmountDueInput): number {
  if (booking.payment_method === 'deposit' && booking.deposit_amount) {
    return booking.deposit_amount;
  }
  return booking.total_amount;
}

export interface RoomSelectionItem {
  room_type_label?: string | null;
  quantity?: number;
}

// The booking's room_selection JSONB column (written by prepareRoomSelection
// in useBookingFlow.tsx at creation time) lists every chosen room type; the
// reference order-summary line shows only the first.
export function resolveRoomTypeLabel(selection: RoomSelectionItem[] | null): string {
  return selection?.[0]?.room_type_label || '';
}

const DUTCH_MONTHS = [
  'Januari',
  'Februari',
  'Maart',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Augustus',
  'September',
  'Oktober',
  'November',
  'December',
];

// Reference screenshot capitalizes the month and omits the year (the trip
// name already carries it, e.g. "Umrah Zomer 2025") — unlike the lowercase,
// year-bearing nl-NL Intl formatting the rest of the app uses.
function formatCapitalizedDutchDate(dateString: string): string {
  const dateOnly = parseDateOnly(dateString);
  if (dateOnly) {
    return `${dateOnly.day} ${DUTCH_MONTHS[dateOnly.month - 1]}`;
  }
  const date = new Date(dateString);
  return `${date.getDate()} ${DUTCH_MONTHS[date.getMonth()]}`;
}

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MILLISECONDS_PER_DAY = 1000 * SECONDS_PER_MINUTE * MINUTES_PER_HOUR * HOURS_PER_DAY;

function calculateDurationDays(startDate: string, endDate: string): number {
  const diffMs = Math.abs(new Date(endDate).getTime() - new Date(startDate).getTime());
  return Math.ceil(diffMs / MILLISECONDS_PER_DAY) + 1;
}

export interface TripPackageDescriptionInput {
  tripName: string;
  startDate: string;
  endDate: string;
  roomTypeLabel: string;
}

// "Umrah Zomer 2025 (9 Dagen): BUDGET PAKKET - 3 Augustus t/m 11 Augustus"
export function buildTripPackageDescription(input: TripPackageDescriptionInput): string {
  const duration = calculateDurationDays(input.startDate, input.endDate);
  const dateRange = `${formatCapitalizedDutchDate(input.startDate)} t/m ${formatCapitalizedDutchDate(input.endDate)}`;
  const roomSegment = input.roomTypeLabel ? `: ${input.roomTypeLabel}` : '';
  return `${input.tripName} (${duration} Dagen)${roomSegment} - ${dateRange}`;
}

export type PaymentProvidersConfig = Record<string, boolean | undefined> | null;

// Mirrors PublicBookingPage.tsx's resolveTripOrOrgValue: a trip-level
// override wins over the organization default, which wins over nothing.
export function resolvePaymentProviders(
  tripOverride: PaymentProvidersConfig,
  orgDefault: PaymentProvidersConfig,
): Record<string, boolean | undefined> {
  return tripOverride ?? orgDefault ?? {};
}

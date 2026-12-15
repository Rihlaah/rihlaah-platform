import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES, type PersonTypeConfig } from '@/lib/types/person-type';

import { intlRenderers } from '../../stubs/intl-render';

import BookingSummary from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingSummary';

const { render } = intlRenderers();

vi.mock('@/lib/actions/validate-discount', () => ({
  validateDiscountCode: vi.fn(async () => ({ valid: false })),
}));

/**
 * Card #240 §8: the invoice preview on step 2 allocates travelers by
 * room_type_counts.places (no "N-persoons" name parsing), prices the
 * person types with a rule as their own lines, and keeps a person type
 * without a room place and without a rule on its parents' room at € 0.
 */
const CARD_240_PERSON_TYPES: PersonTypeConfig[] = [
  { name: 'Volwassen', active: true, sortOrder: 1, price_rule: { kind: 'none' }, room_places: 1 },
  {
    name: 'Kinderen zonder bed',
    active: true,
    sortOrder: 2,
    price_rule: { kind: 'fixed', amount: 1375 },
    room_places: 0,
  },
  {
    name: 'Kind met bed',
    active: true,
    sortOrder: 3,
    price_rule: { kind: 'discount', amount: 125 },
    room_places: 1,
  },
  {
    name: 'Baby',
    active: true,
    sortOrder: 4,
    price_rule: { kind: 'fixed', amount: 350 },
    room_places: 0,
  },
];

const ROOM_TYPES = [
  { id: 'double', room_type: '2-persoons', price_per_person: 1925, places: 2 },
  { id: 'single', room_type: '1-persoons', price_per_person: 2675, places: 1 },
];

function renderSummary(overrides: Record<string, unknown> = {}) {
  const props = {
    tripName: 'Umrah November 2037',
    startDate: '2037-11-12',
    endDate: '2037-11-21',
    durationDays: 10,
    personTypes: CARD_240_PERSON_TYPES,
    travelers: { Volwassen: 2, 'Kind met bed': 1, 'Kinderen zonder bed': 1, Baby: 1 },
    roomtypes: ROOM_TYPES,
    selectedRooms: { double: 2, single: 1 },
    extras: [],
    selectedExtras: {},
    depositEnabled: true,
    depositPercentage: 25,
    totalTravelers: 3,
    totalBookedPlaces: 3,
    totalSelectedSpots: 3,
    bookingStep: 2 as const,
    setBookingStep: vi.fn(),
    paymentRegulation: 'deposit' as const,
    setPaymentRegulation: vi.fn(),
    tripId: 'trip-1',
    organizationId: 'org-1',
    discountCodeId: null,
    discountAmount: 0,
    setDiscountCodeId: vi.fn(),
    setDiscountAmount: vi.fn(),
    ...overrides,
  };
  return render(<BookingSummary {...props} />);
}

describe('BookingSummary invoice lines (card #240)', () => {
  it('allocates travelers to rooms by the room type places', () => {
    renderSummary();

    expect(screen.getByText('Volwassen - 2-persoons')).toBeInTheDocument();
    expect(screen.getByText('Kind met bed - 1-persoons')).toBeInTheDocument();
  });

  it('charges a fixed-price person type on its own line', () => {
    renderSummary();

    expect(screen.getByText('Kinderen zonder bed')).toBeInTheDocument();
    expect(screen.getByText('€ 1.375,00')).toBeInTheDocument();
    expect(screen.getByText('€ 350,00')).toBeInTheDocument();
  });

  it('does not show a discount rule as a negative invoice line', () => {
    renderSummary();

    expect(screen.queryByText('€ -125,00')).not.toBeInTheDocument();
  });

  it('deducts the discount in the Korting row with a muted detail line', () => {
    renderSummary();

    expect(screen.getAllByText('Subtotaal').length).toBeGreaterThan(0);
    expect(screen.getAllByText('€ 8.250,00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('- € 125,00').length).toBeGreaterThan(0);
    expect(screen.getByText('Kind met bed: 1 × € 125,00')).toBeInTheDocument();
  });

  it('totals the booking at the §8 amount', () => {
    renderSummary();

    expect(screen.getAllByText('€ 8.125,00').length).toBeGreaterThan(0);
  });

  it('keeps a place-less person type without a rule on its parents room at no charge', () => {
    renderSummary({
      personTypes: DEFAULT_PERSON_TYPES,
      travelers: { Volwassenen: 2, Kinderen: 1, "Baby's": 1 },
      roomtypes: [{ id: 'double', room_type: '2-persoons', price_per_person: 1500, places: 2 }],
      selectedRooms: { double: 3 },
    });

    expect(screen.getByText('Baby (op kamer bij ouders)')).toBeInTheDocument();
    expect(screen.getAllByText('€ 0,00').length).toBeGreaterThan(0);
  });
});

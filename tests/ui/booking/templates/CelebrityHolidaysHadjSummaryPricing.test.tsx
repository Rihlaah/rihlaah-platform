import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES, type PersonTypeConfig } from '@/lib/types/person-type';
import CelebrityHolidaysHadjSummary, {
  type CelebrityHolidaysHadjSummaryProps,
} from '@/components/booking/templates/CelebrityHolidaysHadjSummary';

/**
 * Card #240 §8: same worked example as BookingSummaryLines.test.tsx —
 * 2 Volwassen (none), 1 Kind met bed (discount 125), 1 Kinderen zonder bed
 * (fixed 1375), 1 Baby (fixed 350), rooms 2-persoons x2 @1925 +
 * 1-persoons x1 @2675. Person discounts move out of the item rows and into
 * the Korting row of the "Uw selectie" totals box, with a muted detail line
 * per discount type underneath.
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
  { id: 'double', room_type: '2-persoons', price_per_person: 1925 },
  { id: 'single', room_type: '1-persoons', price_per_person: 2675 },
];

function baseProps(
  overrides: Partial<CelebrityHolidaysHadjSummaryProps> = {},
): CelebrityHolidaysHadjSummaryProps {
  return {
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
    depositEnabled: false,
    depositPercentage: null,
    totalTravelers: 3,
    totalBookedPlaces: 3,
    totalSelectedSpots: 3,
    bookingStep: 1,
    setBookingStep: vi.fn(),
    paymentRegulation: 'full',
    setPaymentRegulation: vi.fn(),
    discountAmount: 0,
    isSoldOut: false,
    ...overrides,
  };
}

describe('CelebrityHolidaysHadjSummary pricing (card #240 §8)', () => {
  it('shows the gross Subtotaal, Korting with a detail line, and the unchanged Totaal', () => {
    render(<CelebrityHolidaysHadjSummary {...baseProps()} />);

    expect(screen.getByText('€8250')).toBeInTheDocument();
    expect(screen.getByText('- €125')).toBeInTheDocument();
    expect(screen.getByText('Kind met bed: 1 × €125')).toBeInTheDocument();
    expect(screen.getByText('€8125')).toBeInTheDocument();
  });

  it('leaves the totals unchanged for the legacy config (every rule "none")', () => {
    render(
      <CelebrityHolidaysHadjSummary
        {...baseProps({
          personTypes: DEFAULT_PERSON_TYPES,
          travelers: { Volwassenen: 2, Kinderen: 1, "Baby's": 1 },
          roomtypes: [{ id: 'double', room_type: '2-persoons', price_per_person: 1500 }],
          selectedRooms: { double: 3 },
        })}
      />,
    );

    expect(screen.getAllByText('€4500').length).toBe(2); // Subtotaal and Totaal both unchanged
    expect(screen.getByText('- €0')).toBeInTheDocument();
    expect(screen.queryByText(/×/)).not.toBeInTheDocument();
  });
});

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CelebrityHolidaysHadjSummary, {
  type CelebrityHolidaysHadjSummaryProps,
} from '@/components/booking/templates/CelebrityHolidaysHadjSummary';

/**
 * Trello #208: the rule under "Uw selectie" is Elementor's "rectangles"
 * pattern -- a 60x30 SVG dash masked into a 26.7px x 1.1px tile. Without
 * preserveAspectRatio='none' the browser letterboxes the SVG and every dash
 * collapses to a ~1px dot, which is what the reviewer saw on develop.
 */
const props: CelebrityHolidaysHadjSummaryProps = {
  tripName: 'Umrah November 2037',
  startDate: '2037-11-12',
  endDate: '2037-11-21',
  durationDays: 10,
  personTypes: [
    {
      name: 'Volwassenen',
      active: true,
      sortOrder: 1,
      price_rule: { kind: 'none' },
      room_places: 1,
    },
  ],
  travelers: { Volwassenen: 1 },
  roomtypes: [],
  selectedRooms: {},
  extras: [],
  selectedExtras: {},
  depositEnabled: false,
  depositPercentage: null,
  totalTravelers: 1,
  totalBookedPlaces: 1,
  totalSelectedSpots: 1,
  bookingStep: 1,
  setBookingStep: () => {},
  paymentRegulation: 'full',
  setPaymentRegulation: () => {},
  discountAmount: 0,
  isSoldOut: false,
};

describe('CelebrityHolidaysHadjSummary "Uw selectie" divider', () => {
  it('stretches the dash SVG into the tile and round-repeats it like the reference', () => {
    const { container } = render(<CelebrityHolidaysHadjSummary {...props} />);
    const rule = container.querySelector('h2 + div > div') as HTMLElement;

    expect(rule.style.maskImage).toContain("preserveAspectRatio='none'");
    expect(rule.style.maskSize).toBe('26.7px 100%');
    expect(rule.style.maskRepeat).toBe('round');
  });
});

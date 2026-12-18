import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import CelebrityHolidaysHadjDeparture, {
  type TemplateFlightItem,
} from '@/components/booking/templates/CelebrityHolidaysHadjDeparture';
import CelebrityHolidaysHadjSummary, {
  type CelebrityHolidaysHadjSummaryProps,
} from '@/components/booking/templates/CelebrityHolidaysHadjSummary';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #681, bug 7: the Hadj template wrote trip and leg dates as the raw
// "2037-11-12" text. A visitor now reads them as a Dutch date, on the same
// calendar day in every zone. The flight strip alone writes ISO dates, like the live theme.

const ORIGINAL_TZ = process.env.TZ;
// The lookarounds keep two Dutch dates written next to each other from matching.
const ISO_DATE = /(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/;
const VISITOR_ZONES = ['Europe/Amsterdam', 'America/Los_Angeles', 'Asia/Jakarta'];

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

const OUTBOUND: TemplateFlightItem = {
  flight_type: 'heen',
  leg_order: 1,
  departure_date: '2037-11-12',
  departure_time: '10:25:00',
  departure_time_zone: 'Europe/Amsterdam',
  arrival_time: '18:40:00',
  arrival_time_zone: 'Asia/Riyadh',
  departure_airport: 'Amsterdam - Schiphol',
  arrival_airport: 'Jeddah - King Abdulaziz',
};

const RETURN: TemplateFlightItem = {
  ...OUTBOUND,
  flight_type: 'terug',
  departure_date: '2037-11-21',
  departure_time_zone: 'Asia/Riyadh',
  arrival_time_zone: 'Europe/Amsterdam',
};

const SUMMARY_PROPS: CelebrityHolidaysHadjSummaryProps = {
  tripName: 'Umrah november 2037',
  startDate: '2037-11-12',
  endDate: '2037-11-21',
  durationDays: 10,
  personTypes: [],
  travelers: {},
  roomtypes: [],
  selectedRooms: {},
  extras: [],
  selectedExtras: {},
  depositEnabled: false,
  depositPercentage: null,
  totalTravelers: 0,
  totalBookedPlaces: 0,
  totalSelectedSpots: 0,
  bookingStep: 1,
  setBookingStep: () => {},
  paymentRegulation: 'full',
  setPaymentRegulation: () => {},
  discountAmount: 0,
  isSoldOut: false,
};

describe.each(VISITOR_ZONES)('Hadj template dates for a visitor in %s', (zone) => {
  it('writes the period card as Dutch dates and the flight strip as ISO dates', () => {
    process.env.TZ = zone;
    const { container } = render(
      <CelebrityHolidaysHadjDeparture
        tripName="Umrah november 2037"
        startDate="2037-11-12"
        endDate="2037-11-21"
        durationDays={10}
        flights={[OUTBOUND, RETURN]}
      />,
      { wrapper },
    );

    // The period card keeps the Dutch order; under each flight card the date reads like the live theme.
    expect(screen.getAllByText('12-11-2037')).toHaveLength(1);
    expect(screen.getAllByText('21-11-2037')).toHaveLength(1);
    expect(screen.getAllByText('2037-11-12')).toHaveLength(1);
    expect(screen.getAllByText('2037-11-21')).toHaveLength(1);
    expect(container.textContent).toMatch(ISO_DATE);
  });

  it('writes the departure and return day of the order summary as Dutch dates', () => {
    process.env.TZ = zone;
    const { container } = render(<CelebrityHolidaysHadjSummary {...SUMMARY_PROPS} />, { wrapper });

    expect(screen.getByText('12-11-2037')).toBeInTheDocument();
    expect(screen.getByText('21-11-2037')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(ISO_DATE);
  });
});

describe('Hadj template summary without dates', () => {
  it('keeps the dash for a missing date', () => {
    render(<CelebrityHolidaysHadjSummary {...SUMMARY_PROPS} startDate={null} endDate={null} />, {
      wrapper,
    });

    expect(screen.getAllByText('-')).toHaveLength(2);
  });
});

import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import CelebrityHolidaysHadjDeparture, {
  type TemplateFlightItem,
} from '@/components/booking/templates/CelebrityHolidaysHadjDeparture';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const ORIGINAL_TZ = process.env.TZ;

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
  departure_date: '2026-12-05',
  departure_time: '10:25:00',
  departure_time_zone: 'Europe/Amsterdam',
  arrival_time: '18:40:00',
  arrival_time_zone: 'Asia/Riyadh',
  departure_airport: 'Amsterdam - Schiphol',
  arrival_airport: 'Jeddah - King Abdulaziz',
};

const RETURN_NIGHT: TemplateFlightItem = {
  flight_type: 'terug',
  leg_order: 1,
  departure_date: '2026-12-19',
  departure_time: '23:30:00',
  departure_time_zone: 'Asia/Riyadh',
  arrival_time: '04:55:00',
  arrival_time_zone: 'Europe/Amsterdam',
  departure_airport: 'Jeddah - King Abdulaziz',
  arrival_airport: 'Amsterdam - Schiphol',
};

function renderDeparture(flights: TemplateFlightItem[]) {
  return render(
    <CelebrityHolidaysHadjDeparture
      tripName="Umrah december"
      startDate="2026-12-05"
      endDate="2026-12-19"
      durationDays={14}
      flights={flights}
    />,
    { wrapper },
  );
}

describe('CelebrityHolidaysHadjDeparture flight duration (card #681, bug 5)', () => {
  it('shows the real duration of Amsterdam to Riyadh, not the difference of the wall times', () => {
    process.env.TZ = 'Europe/Amsterdam';
    renderDeparture([OUTBOUND]);

    expect(screen.getByText('6u 15m (Nonstop)')).toBeInTheDocument();
    expect(screen.queryByText(/^8u 15m/)).not.toBeInTheDocument();
  });

  it('shows a duration for a flight that lands after midnight', () => {
    process.env.TZ = 'Europe/Amsterdam';
    renderDeparture([OUTBOUND, RETURN_NIGHT]);

    expect(screen.getByText('7u 25m (Nonstop)')).toBeInTheDocument();
  });

  it('hides the duration when an airport zone is unknown', () => {
    process.env.TZ = 'Europe/Amsterdam';
    renderDeparture([{ ...OUTBOUND, arrival_time_zone: null }]);

    expect(screen.getByText('(Nonstop)')).toBeInTheDocument();
    expect(screen.queryByText(/\d+u \d+m/)).not.toBeInTheDocument();
  });
});

describe('CelebrityHolidaysHadjDeparture flight times follow contract 2.3', () => {
  it('puts a GMT badge on both ends and the visitor time under the other zone', () => {
    process.env.TZ = 'Europe/Amsterdam';
    renderDeparture([OUTBOUND]);

    const [departure, arrival] = screen.getAllByTestId('place-time');
    expect(within(departure).getByText('10:25')).toBeInTheDocument();
    expect(within(departure).getByLabelText('tijdzone GMT+1 · lokale tijd')).toBeInTheDocument();
    expect(within(arrival).getByText('18:40')).toBeInTheDocument();
    expect(within(arrival).getByLabelText('tijdzone GMT+3')).toBeInTheDocument();
    expect(within(arrival).getByTestId('place-time-local')).toHaveTextContent(
      '= 16:40 lokale tijd (GMT+1)',
    );
  });

  it('keeps the plain times for flights without zones (older backend)', () => {
    process.env.TZ = 'Europe/Amsterdam';
    renderDeparture([{ ...OUTBOUND, departure_time_zone: null, arrival_time_zone: null }]);

    expect(screen.getByText('10:25')).toBeInTheDocument();
    expect(screen.getByText('18:40')).toBeInTheDocument();
    expect(screen.queryByTestId('time-zone-badge')).not.toBeInTheDocument();
  });
});

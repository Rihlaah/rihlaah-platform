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

describe('CelebrityHolidaysHadjDeparture flight times keep the airport clock (contract 2.3)', () => {
  it('shows the airport clock on both ends, without the "Tijd ter plaatse" line (card #757)', () => {
    process.env.TZ = 'Europe/Amsterdam';
    renderDeparture([OUTBOUND]);

    const [departure, arrival] = screen.getAllByTestId('airport-time');
    expect(within(departure).getByText('10:25')).toBeInTheDocument();
    expect(within(arrival).getByText('18:40')).toBeInTheDocument();
    expect(screen.queryByTestId('airport-time-line')).not.toBeInTheDocument();
    expect(screen.queryByText(/Tijd ter plaatse/)).not.toBeInTheDocument();
  });

  it('keeps the plain times for flights without zones (older backend)', () => {
    process.env.TZ = 'Europe/Amsterdam';
    renderDeparture([{ ...OUTBOUND, departure_time_zone: null, arrival_time_zone: null }]);

    expect(screen.getByText('10:25')).toBeInTheDocument();
    expect(screen.getByText('18:40')).toBeInTheDocument();
    expect(screen.queryByTestId('airport-time-line')).not.toBeInTheDocument();
  });
});

describe('CelebrityHolidaysHadjDeparture airports and the aeroplane (card #757)', () => {
  it('names an airport by its three-letter code', () => {
    renderDeparture([
      {
        ...OUTBOUND,
        departure_airport_ref: { city: 'Amsterdam', iata_code: 'AMS' },
        arrival_airport_ref: { city: 'Jeddah', iata_code: 'JED' },
      },
    ]);

    expect(screen.getByText('Airport: AMS')).toBeInTheDocument();
    expect(screen.getByText('Airport: JED')).toBeInTheDocument();
  });

  it('uses the departure of the first leg and the arrival of the last leg of a journey', () => {
    renderDeparture([
      {
        ...OUTBOUND,
        leg_order: 1,
        departure_airport_ref: { iata_code: 'AMS' },
        arrival_airport_ref: { city: 'Medina', iata_code: 'MED' },
      },
      {
        ...OUTBOUND,
        leg_order: 2,
        departure_airport_ref: { iata_code: 'MED' },
        arrival_airport_ref: { iata_code: 'JED' },
      },
    ]);

    expect(screen.getByText('Airport: AMS')).toBeInTheDocument();
    expect(screen.getByText('Airport: JED')).toBeInTheDocument();
    expect(screen.queryByText('Airport: MED')).not.toBeInTheDocument();
  });

  it('keeps the text of the airport without a code', () => {
    renderDeparture([OUTBOUND]);

    expect(screen.getByText('Airport: Amsterdam')).toBeInTheDocument();
    expect(screen.getByText('Airport: Jeddah')).toBeInTheDocument();
  });

  it('draws the live aeroplane between the dashed lines', () => {
    const { container } = renderDeparture([OUTBOUND]);

    const plane = container.querySelector('img[src$="/flight-connector.svg"]');
    expect(plane).not.toBeNull();
    expect(plane).toHaveAttribute('alt', '');
  });
});

describe('CelebrityHolidaysHadjDeparture flight strip layout (card #757)', () => {
  it('keeps the duration on one line', () => {
    renderDeparture([
      { ...OUTBOUND, arrival_airport_ref: { city: 'Amman', iata_code: 'AMM' } },
      { ...OUTBOUND, leg_order: 2, departure_time: '20:00:00', arrival_time: '23:00:00' },
    ]);

    const duration = screen.getByText(/\(Via Amman\)$/);
    expect(duration.className).toContain('whitespace-nowrap');
    expect(duration.className).not.toContain('break-words');
  });

  it('writes the date under the duration in ISO order', () => {
    renderDeparture([OUTBOUND]);

    expect(screen.getByTestId('leg-date')).toHaveTextContent('2026-12-05');
  });

  it('gives the dashed lines room and keeps the airport line on one line', () => {
    const { container } = renderDeparture([OUTBOUND]);

    const dashes = container.querySelectorAll('[data-testid="leg-dash"]');
    expect(dashes).toHaveLength(2);
    dashes.forEach((dash) => expect(dash.className).toContain('min-w-[24px]'));
    expect(screen.getByText('Airport: Amsterdam').className).toContain('whitespace-nowrap');
  });
});

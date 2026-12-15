import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import FlightEndTime from '@/components/organizer/FlightEndTime';

import { intlWrapper } from '../../../stubs/intl-wrapper';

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

const OUTBOUND = {
  departure_date: '2026-12-05',
  departure_time: '10:25:00',
  departure_time_zone: 'Europe/Amsterdam',
  arrival_time: '18:40:00',
  arrival_time_zone: 'Asia/Riyadh',
};

const NIGHT_RETURN = {
  departure_date: '2026-12-19',
  departure_time: '23:30:00',
  departure_time_zone: 'Asia/Riyadh',
  arrival_time: '04:55:00',
  arrival_time_zone: 'Europe/Amsterdam',
};

describe('FlightEndTime', () => {
  it('shows the departure time with the badge of the departure airport', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<FlightEndTime flight={OUTBOUND} end="departure" />, { wrapper });

    const place = screen.getByTestId('place-time');
    expect(within(place).getByText('10:25')).toBeInTheDocument();
    expect(within(place).getByLabelText('tijdzone GMT+1 · lokale tijd')).toBeInTheDocument();
  });

  it('shows the arrival time in the airport zone and the viewer time under it', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<FlightEndTime flight={OUTBOUND} end="arrival" />, { wrapper });

    expect(screen.getByText('18:40')).toBeInTheDocument();
    expect(screen.getByLabelText('tijdzone GMT+3')).toBeInTheDocument();
    expect(screen.getByTestId('place-time-local')).toHaveTextContent('= 16:40 lokale tijd (GMT+1)');
    expect(screen.queryByTestId('flight-day-offset')).not.toBeInTheDocument();
  });

  it('marks a flight that lands the next day with +1 dag (contract vector 2)', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<FlightEndTime flight={NIGHT_RETURN} end="arrival" />, { wrapper });

    expect(screen.getByTestId('flight-day-offset')).toHaveTextContent('+1 dag');
  });

  it('puts no day marker on the departure end', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<FlightEndTime flight={NIGHT_RETURN} end="departure" />, { wrapper });

    expect(screen.queryByTestId('flight-day-offset')).not.toBeInTheDocument();
  });

  it('shows the plain time and the clock-time guess for a flight without zones', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(
      <FlightEndTime
        flight={{
          departure_date: '2026-12-19',
          departure_time: '23:30:00',
          arrival_time: '04:55:00',
        }}
        end="arrival"
      />,
      { wrapper },
    );

    expect(screen.getByText('04:55')).toBeInTheDocument();
    expect(screen.queryByTestId('time-zone-badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('flight-day-offset')).toHaveTextContent('+1 dag');
  });
});

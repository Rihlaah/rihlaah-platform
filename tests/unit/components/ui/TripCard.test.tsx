import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import TripCard from '@/components/ui/TripCard';

import { intlWrapper } from '../../../stubs/intl-wrapper';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const TRIP = {
  id: 'trip-1',
  trip_name: 'Umrah Juni',
  start_date: '2026-06-01',
  end_date: '2026-06-10',
  pilgrim_count: 12,
};

describe('TripCard responsive layout (card #316)', () => {
  it('stacks the metric row on small screens and spreads it from sm up', () => {
    render(<TripCard trip={TRIP} />, { wrapper });

    const metricRow = screen.getByAltText('Pelgrims').closest('div.grid');
    expect(metricRow).toHaveClass('grid-cols-1', 'sm:grid-cols-3');
    expect(metricRow).not.toHaveClass('grid-cols-3');
    expect(metricRow).not.toHaveClass('mr-8');
  });

  it('only enforces the 150px metric width from sm up', () => {
    render(<TripCard trip={TRIP} />, { wrapper });

    const metric = screen.getByAltText('Pelgrims').closest('div.flex.flex-col');
    expect(metric).toHaveClass('sm:min-w-[150px]');
    expect(metric).not.toHaveClass('min-w-[150px]');
  });
});

// Card #604: a trip without a guide shows a neutral "-".
describe('TripCard guide label (card #604)', () => {
  it('shows "-" when the trip has no guide', () => {
    render(<TripCard trip={TRIP} />, { wrapper });

    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it('shows "-" when guides_info is null', () => {
    render(<TripCard trip={{ ...TRIP, guides_info: null }} />, { wrapper });

    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it('shows the full name of a single guide (card #610)', () => {
    render(<TripCard trip={{ ...TRIP, guides_info: 'Yusuf Bakker' }} />, { wrapper });

    expect(screen.getByText('Yusuf Bakker')).toBeInTheDocument();
  });

  it('shows several guides as the comma-separated first names (card #610)', () => {
    render(<TripCard trip={{ ...TRIP, guides_info: 'Yusuf, Aisha' }} />, { wrapper });

    expect(screen.getByText('Yusuf, Aisha')).toBeInTheDocument();
  });
});

// Card #681, bug 11: a trip is "on the road" from its first to its last calendar day,
// read as the Dutch calendar day, whatever zone the viewer's browser is in.
describe('TripCard current location by Dutch calendar day (card #681)', () => {
  const originalTimeZone = process.env.TZ;
  const WITH_STAYS = {
    ...TRIP,
    trip_accommodations: [
      { id: 'stay-1', city: 'Medina', check_in_date: '2026-06-01', check_out_date: '2026-06-05' },
    ],
  };

  afterEach(() => {
    vi.useRealTimers();
    if (originalTimeZone === undefined) {
      delete process.env.TZ;
      return;
    }
    process.env.TZ = originalTimeZone;
  });

  function renderAt(browserZone: string, now: string, trip = TRIP) {
    process.env.TZ = browserZone;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(now));
    render(<TripCard trip={trip} />, { wrapper });
  }

  it('is not on the road on the Dutch day before the first day, for a viewer in Los Angeles', () => {
    // 31 May 23:30 in Amsterdam, 14:30 in Los Angeles.
    renderAt('America/Los_Angeles', '2026-05-31T21:30:00Z');

    expect(screen.getByText('Nog niet op reis')).toBeInTheDocument();
  });

  it('is on the road on the last Dutch day, for a viewer in Los Angeles', () => {
    // 10 June 23:30 in Amsterdam, 14:30 on 10 June in Los Angeles.
    renderAt('America/Los_Angeles', '2026-06-10T21:30:00Z');

    expect(screen.getByText('Onbekend')).toBeInTheDocument();
  });

  it('is on the road on the last Dutch day, for a viewer in Jakarta already on 11 June', () => {
    // 10 June 20:00 in Amsterdam, 11 June 01:00 in Jakarta.
    renderAt('Asia/Jakarta', '2026-06-10T18:00:00Z');

    expect(screen.getByText('Onbekend')).toBeInTheDocument();
  });

  it('is no longer on the road on the Dutch day after the last day', () => {
    // 11 June 00:30 in Amsterdam, 10 June 15:30 in Los Angeles.
    renderAt('America/Los_Angeles', '2026-06-10T22:30:00Z');

    expect(screen.getByText('Nog niet op reis')).toBeInTheDocument();
  });

  it('names the city of the stay on its last Dutch day, for a viewer in Los Angeles', () => {
    // 5 June 23:30 in Amsterdam, 14:30 on 5 June in Los Angeles.
    renderAt('America/Los_Angeles', '2026-06-05T21:30:00Z', WITH_STAYS);

    expect(screen.getByText('Medina')).toBeInTheDocument();
  });
});

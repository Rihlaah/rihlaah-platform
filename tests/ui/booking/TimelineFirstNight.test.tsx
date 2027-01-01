import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import MobileTimeline from '@/components/booking/MobileTimeline';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { BookingAccommodation } from '@/components/booking/DesktopBookingView';

import TimelineGrid from '@/app/(public)/book/[orgSlug]/[tripSlug]/TimelineGrid';

// Card #854: a stay on the booking timeline runs from its first hotel night.

const medina = {
  hotel_name: 'Dar',
  city: 'Medina',
  check_in_date: '2027-03-01',
  check_out_date: '2027-03-05',
};
// A late bus on 5 March reaches Mekka after midnight.
const mekka = {
  hotel_name: 'VOCO',
  city: 'Mekka',
  first_night_date: '2027-03-05',
  check_in_date: '2027-03-06',
  check_out_date: '2027-03-09',
};
const bus = { transport_date: '2027-03-05', transport_type: 'Bus', route_name: 'Dar > Toren' };
const days = [new Date('2027-03-05T12:00:00')];
const wrapper = await intlWrapper('nl');

const toYMD = (value: string | Date) =>
  typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);

function renderGrid(accommodations: BookingAccommodation[], startDate = '2027-03-01') {
  const getGridPosition = vi.fn(() => ({ colStart: 1, colSpan: 1 }));
  render(
    <TimelineGrid
      days={days}
      startDate={startDate}
      endDate="2027-03-09"
      flights={[]}
      accommodations={accommodations}
      transport={[bus]}
      activities={[]}
      importantDates={new Set()}
      gridTemplateCols="1fr"
      toYMD={toYMD}
      getGridPosition={getGridPosition}
      isIntercityTransport={() => true}
      resolveAccCity={(accommodation) => accommodation?.city ?? null}
    />,
    { wrapper },
  );
  return getGridPosition;
}

function renderMobile(accommodations: BookingAccommodation[]) {
  render(
    <MobileTimeline
      trip={{ start_date: '2027-03-01', end_date: '2027-03-09' }}
      days={days}
      flights={[]}
      accommodations={accommodations}
      transport={[bus]}
      activities={[]}
      buttonColor={null}
    />,
    { wrapper },
  );
}

describe.each([
  ['desktop', renderGrid],
  ['mobile', renderMobile],
])('the %s timeline', (_view, renderView) => {
  it('counts the nights from the first hotel night', () => {
    renderView([mekka]);

    expect(screen.getByText('4 nachten')).toBeInTheDocument();
  });

  it('counts from the check-in date for a stay without its own first night', () => {
    renderView([{ ...mekka, first_night_date: null }]);

    expect(screen.getByText('3 nachten')).toBeInTheDocument();
  });

  it('names the city a late bus goes to', () => {
    renderView([medina, mekka]);

    expect(screen.getByText(/Medina.+Mekka/)).toBeInTheDocument();
  });
});

describe('where the desktop timeline places a stay', () => {
  it('starts the block on the first hotel night', () => {
    const getGridPosition = renderGrid([mekka]);

    expect(getGridPosition).toHaveBeenCalledWith('2027-03-01', '2027-03-05', '2027-03-09');
  });

  it('starts it on the first day of the trip for a night before the departure', () => {
    const early = { ...medina, first_night_date: '2027-02-28' };
    const getGridPosition = renderGrid([early]);

    expect(getGridPosition).toHaveBeenCalledWith('2027-03-01', '2027-03-01', '2027-03-05');
    expect(screen.getByText('5 nachten')).toBeInTheDocument();
  });
});

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import MobileTimeline from '@/components/booking/MobileTimeline';

import { intlWrapper } from '../../stubs/intl-wrapper';

import TimelineGrid from '@/app/(public)/book/[orgSlug]/[tripSlug]/TimelineGrid';

// Card #802: one block per stay, which says when an upgrade hotel can be booked.

const stay = {
  hotel_name: 'VOCO',
  city: 'Mekka',
  check_in_date: '2027-03-01',
  check_out_date: '2027-03-06',
};
const days = [new Date('2027-03-01')];
const HINT = /Upgrade mogelijk: .*The Address/;
const wrapper = await intlWrapper('nl');

function renderGrid(accommodation: Record<string, string>) {
  render(
    <TimelineGrid
      days={days}
      startDate="2027-03-01"
      endDate="2027-03-06"
      flights={[]}
      accommodations={[accommodation]}
      transport={[]}
      activities={[]}
      importantDates={new Set()}
      gridTemplateCols="1fr"
      toYMD={String}
      getGridPosition={() => ({ colStart: 1, colSpan: 1 })}
      isIntercityTransport={vi.fn(() => false)}
      resolveAccCity={() => null}
    />,
    { wrapper },
  );
}

function renderMobile(accommodation: Record<string, string>) {
  render(
    <MobileTimeline
      trip={{ start_date: '2027-03-01', end_date: '2027-03-06' }}
      days={days}
      flights={[]}
      accommodations={[accommodation]}
      transport={[]}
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
  it('names the upgrade hotel on the stay', () => {
    renderView({ ...stay, upgrade_hotel_name: 'The Address' });

    expect(screen.getByText(HINT)).toBeInTheDocument();
  });

  it('says nothing for a stay without upgrade hotel', () => {
    renderView(stay);

    expect(screen.queryByText(/Upgrade mogelijk/)).not.toBeInTheDocument();
  });
});

import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import PlaceTime from '@/components/time-zone/PlaceTime';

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

// Card #832: a trip time is shown on the clock of its place, whatever the zone of the viewer.
describe('PlaceTime', () => {
  it.each(['Europe/Amsterdam', 'Asia/Riyadh', 'America/Los_Angeles'])(
    'a viewer in %s reads the clock of the place, with a line that says so',
    (viewerZone) => {
      process.env.TZ = viewerZone;
      render(<PlaceTime time="01:00:00" zone="Asia/Riyadh" />, { wrapper });
      expect(screen.getByTestId('place-time-value')).toHaveTextContent(/^01:00$/);
      expect(screen.getByTestId('place-time-line')).toHaveTextContent(/^\(tijd op locatie\)$/);
    },
  );

  it.each([null, 'Mars/Olympus_Mons'])(
    'zone %s (old data): the stored time, not called local',
    (zone) => {
      render(<PlaceTime time="14:15:00" zone={zone} />, { wrapper });
      expect(screen.getByTestId('place-time')).toHaveTextContent(/^14:15$/);
    },
  );

  it('shows the deadline on the same clock', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<PlaceTime time="14:15" zone="Asia/Riyadh" deadlineTime="13:00:00" />, { wrapper });
    expect(screen.getByTestId('place-time-deadline')).toHaveTextContent(/^Deadline 13:00$/);
  });

  it('shows no line without a time', () => {
    render(<PlaceTime time={null} zone="Asia/Riyadh" />, { wrapper });
    expect(screen.getByTestId('place-time')).toHaveTextContent(/^$/);
  });
});

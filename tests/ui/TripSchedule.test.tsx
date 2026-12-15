import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import TripSchedule from '@/components/ui/TripSchedule';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const ORIGINAL_TZ = process.env.TZ;

const scheduleState = vi.hoisted(() => ({ activities: [] as Record<string, unknown>[] }));

vi.mock('@/hooks/queries/useTrips', () => {
  const mutation = { mutateAsync: vi.fn() };
  return {
    useTripSchedule: () => ({ data: scheduleState.activities, isPending: false, error: null }),
    useCreateActivity: () => mutation,
    useUpdateActivity: () => mutation,
    useDeleteActivity: () => mutation,
  };
});

vi.mock('next/image', () => ({
  default: (props: { alt: string }) => <span role="img" aria-label={props.alt} />,
}));

function activity(overrides: Record<string, unknown>) {
  return {
    id: 'a',
    trip_id: 'trip-1',
    date: '2026-12-14',
    time: '10:00:00',
    name: 'Activiteit',
    description: '',
    is_manual: true,
    time_zone: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ groups: [] }) })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

async function openFirstDay() {
  await userEvent.click(screen.getByText(/Dag 1 -/));
}

describe('TripSchedule time zones', () => {
  it('shows the time of a Riyadh activity on the Amsterdam device clock, no badge', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    scheduleState.activities = [
      activity({ id: 'a', time: '14:15:00', name: 'Rondleiding', time_zone: 'Asia/Riyadh' }),
    ];
    render(<TripSchedule tripId="trip-1" startDate="2026-12-14" endDate="2026-12-14" />, {
      wrapper,
    });
    await openFirstDay();

    expect(screen.getByText('12:15')).toBeInTheDocument();
    expect(screen.queryByText('14:15')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/tijdzone/)).not.toBeInTheDocument();
    expect(screen.queryByText(/lokale tijd/)).not.toBeInTheDocument();
  });

  it('shows the same clock when the device is in the zone of the activity', async () => {
    process.env.TZ = 'Asia/Riyadh';
    scheduleState.activities = [activity({ time: '14:15:00', time_zone: 'Asia/Riyadh' })];
    render(<TripSchedule tripId="trip-1" startDate="2026-12-14" endDate="2026-12-14" />, {
      wrapper,
    });
    await openFirstDay();

    expect(screen.getByText('14:15')).toBeInTheDocument();
    expect(screen.queryByText(/GMT/)).not.toBeInTheDocument();
  });

  it('keeps showing the plain time for an activity without a zone (older backend)', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    scheduleState.activities = [activity({ time: '14:15:00', time_zone: null })];
    render(<TripSchedule tripId="trip-1" startDate="2026-12-14" endDate="2026-12-14" />, {
      wrapper,
    });
    await openFirstDay();

    expect(screen.getByText('14:15')).toBeInTheDocument();
    expect(screen.queryByText(/GMT/)).not.toBeInTheDocument();
  });

  it('orders a day by the instant, not by the clock time', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    scheduleState.activities = [
      // 10:00 in Amsterdam is 09:00 UTC, 11:00 in Riyadh is 08:00 UTC: Riyadh happens first.
      activity({ id: 'ams', time: '10:00:00', name: 'Amsterdam', time_zone: 'Europe/Amsterdam' }),
      activity({ id: 'ruh', time: '11:00:00', name: 'Riyadh', time_zone: 'Asia/Riyadh' }),
    ];
    render(<TripSchedule tripId="trip-1" startDate="2026-12-14" endDate="2026-12-14" />, {
      wrapper,
    });
    await openFirstDay();

    const names = screen.getAllByText(/^(Amsterdam|Riyadh)$/).map((element) => element.textContent);
    expect(names).toEqual(['Riyadh', 'Amsterdam']);
  });

  it('shows the deadline on the device clock', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    scheduleState.activities = [
      activity({ time: '14:15:00', time_zone: 'Asia/Riyadh', deadline_time: '13:00:00' }),
    ];
    render(<TripSchedule tripId="trip-1" startDate="2026-12-14" endDate="2026-12-14" />, {
      wrapper,
    });
    await openFirstDay();

    const row = screen.getByTestId('place-time');
    expect(within(row).getByTestId('place-time-deadline')).toHaveTextContent(/^Deadline 11:00$/);
  });
});

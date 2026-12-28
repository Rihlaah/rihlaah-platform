import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ActivityEditModal from '@/components/modals/ActivityEditModal';
import TripSchedule from '@/components/ui/TripSchedule';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the trip planner and its activity form in English and Arabic.
// Names and descriptions of activities are data and stay as typed.

vi.mock('@/hooks/queries/useTrips', () => {
  const mutation = { mutateAsync: vi.fn() };
  return {
    useTripSchedule: () => ({
      data: [
        {
          id: 'a',
          trip_id: 'trip-1',
          date: '2026-12-14',
          time: '10:00:00',
          name: 'Ontbijt',
          description: 'Samen eten',
          is_manual: true,
          time_zone: null,
        },
      ],
      isPending: false,
      error: null,
    }),
    useCreateActivity: () => mutation,
    useUpdateActivity: () => mutation,
    useDeleteActivity: () => mutation,
  };
});

vi.mock('next/image', () => ({
  default: (props: { alt: string }) => <span role="img" aria-label={props.alt} />,
}));

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ groups: [] }) })),
  );
});

describe('trip schedule', () => {
  it('names the day in English', async () => {
    render(<TripSchedule tripId="trip-1" startDate="2026-12-14" endDate="2026-12-14" />, {
      wrapper: await intlWrapper('en'),
    });
    expect(screen.getByText('Day 1 - Monday 14 December 2026')).toBeInTheDocument();
  });

  it('names the day in Arabic with Western digits', async () => {
    render(<TripSchedule tripId="trip-1" startDate="2026-12-14" endDate="2026-12-14" />, {
      wrapper: await intlWrapper('ar'),
    });
    expect(screen.getByText(/^اليوم 1 - /)).toHaveTextContent('14 ديسمبر 2026');
  });

  it('titles the activity form in Arabic', async () => {
    render(
      <ActivityEditModal
        isOpen
        onClose={() => {}}
        activity={null}
        onSave={() => {}}
        onDelete={() => {}}
        onCreate={() => {}}
        isCreateMode
        selectedDate="2026-12-14"
      />,
      { wrapper: await intlWrapper('ar') },
    );
    expect(screen.getByText('نشاط جديد')).toBeInTheDocument();
    expect(screen.getByText('الفئة المستهدفة')).toBeInTheDocument();
  });
});

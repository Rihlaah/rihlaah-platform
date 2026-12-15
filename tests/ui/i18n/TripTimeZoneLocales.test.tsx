import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import CreateGroupModal from '@/components/organizer/CreateGroupModal';
import FlightEndTime from '@/components/organizer/FlightEndTime';
import PlaceTime from '@/components/time-zone/PlaceTime';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the time-zone pieces of a trip in English and Arabic.

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('trip time-zone pieces', () => {
  it('words the viewer line of a place time in English', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" />, {
      wrapper: await intlWrapper('en'),
    });
    expect(screen.getByTestId('place-time-local')).toHaveTextContent('= 12:15 local time (GMT+1)');
    expect(screen.getByLabelText('time zone GMT+3')).toBeInTheDocument();
  });

  it('words the viewer line of a place time in Arabic and keeps the time left to right', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" />, {
      wrapper: await intlWrapper('ar'),
    });
    expect(screen.getByTestId('place-time-local')).toHaveTextContent(
      '= 12:15 بالتوقيت المحلي (GMT+1)',
    );
    expect(screen.getByTestId('place-time-value')).toHaveAttribute('dir', 'ltr');
  });

  it('marks a flight landing on another day with the plural of the language', async () => {
    const flight = {
      departure_date: '2026-12-14',
      departure_time: '22:00',
      departure_time_zone: 'Europe/Amsterdam',
      arrival_time: '06:00',
      arrival_time_zone: 'Asia/Riyadh',
    };
    render(<FlightEndTime flight={flight} end="arrival" />, { wrapper: await intlWrapper('ar') });
    expect(screen.getByTestId('flight-day-offset')).toHaveTextContent('+1 يوم');
  });

  it('titles the create-group dialog in Arabic', async () => {
    render(
      <CreateGroupModal
        isOpen
        groupName="Groep 1"
        guides={[]}
        creating={false}
        onClose={() => {}}
        onCreate={() => {}}
      />,
      { wrapper: await intlWrapper('ar') },
    );
    expect(screen.getByText('إضافة مجموعة')).toBeInTheDocument();
    expect(screen.getByText('لا يوجد مرشدون في هذه الشركة بعد')).toBeInTheDocument();
  });
});

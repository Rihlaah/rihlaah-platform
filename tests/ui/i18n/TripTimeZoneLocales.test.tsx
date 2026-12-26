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
  it('words the flight time line in English', async () => {
    render(
      <FlightEndTime
        flight={{
          departure_date: '2026-12-14',
          departure_time: '14:15',
          departure_time_zone: 'Asia/Riyadh',
        }}
        end="departure"
      />,
      { wrapper: await intlWrapper('en') },
    );
    expect(screen.getByTestId('airport-time-line')).toHaveTextContent(
      'Local time at the airport (GMT+3)',
    );
  });

  it('words the flight time line in Arabic and keeps the time left to right', async () => {
    render(
      <FlightEndTime
        flight={{
          departure_date: '2026-12-14',
          departure_time: '14:15',
          departure_time_zone: 'Asia/Riyadh',
        }}
        end="departure"
      />,
      { wrapper: await intlWrapper('ar') },
    );
    expect(screen.getByTestId('airport-time-line')).toHaveTextContent(
      'التوقيت المحلي في المطار (GMT+3)',
    );
    expect(screen.getByTestId('airport-time-value')).toHaveAttribute('dir', 'ltr');
  });

  it('calls a trip time local in English and Arabic', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    const lines = { en: '(local time)', ar: '(التوقيت المحلي)' };
    for (const locale of ['en', 'ar'] as const) {
      const { unmount } = render(<PlaceTime time="14:15" zone="Asia/Riyadh" />, {
        wrapper: await intlWrapper(locale),
      });
      expect(screen.getByTestId('place-time-value')).toHaveTextContent(/^14:15$/);
      expect(screen.getByTestId('place-time-line')).toHaveTextContent(lines[locale]);
      expect(screen.getByTestId('place-time-value')).toHaveAttribute('dir', 'ltr');
      unmount();
    }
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

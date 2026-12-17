import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  TripPilgrimBookingCell,
  TripPilgrimRemoveAction,
} from '@/components/dashboard/TripPilgrimBooking';
import OnlineBookableToggle from '@/components/organizer/OnlineBookableToggle';
import PaymentReminderDaysRow from '@/components/organizer/PaymentReminderDaysRow';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: parts of the trip detail page in English and Arabic. The Dutch copy
// is covered by the tests of each component.

describe('trip detail parts', () => {
  it('speaks English', async () => {
    const wrapper = await intlWrapper('en');
    render(<OnlineBookableToggle checked editing tripHasDeparted={false} onChange={vi.fn()} />, {
      wrapper,
    });
    expect(screen.getByLabelText('Trip bookable online')).toBeInTheDocument();
  });

  it('shows the departed-trip tooltip in Arabic', async () => {
    const wrapper = await intlWrapper('ar');
    render(<OnlineBookableToggle checked editing tripHasDeparted onChange={vi.fn()} />, {
      wrapper,
    });
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent(
      'لا يمكن نشر هذه الرحلة عبر الإنترنت بعد الآن لأن الرحلة قد بدأت.',
    );
  });

  it('labels the payment reminder buttons in English and Arabic', async () => {
    render(<PaymentReminderDaysRow value={21} saving={false} onChange={vi.fn()} />, {
      wrapper: await intlWrapper('en'),
    });
    expect(screen.getByRole('button', { name: 'Decrease Payment reminder' })).toBeInTheDocument();
    render(<PaymentReminderDaysRow value={21} saving={false} onChange={vi.fn()} />, {
      wrapper: await intlWrapper('ar'),
    });
    expect(screen.getByRole('button', { name: 'زيادة تذكير الدفع' })).toBeInTheDocument();
  });

  it('explains a booked pilgrim in the active language', async () => {
    const pilgrim = {
      booking_pilgrim_id: 'bp-1',
      booking_number: 'RH-1',
      booking_id: 'b-1',
    };
    render(<TripPilgrimBookingCell pilgrim={pilgrim} />, { wrapper: await intlWrapper('en') });
    expect(screen.getByText('RH-1')).toBeInTheDocument();
    render(<TripPilgrimRemoveAction pilgrim={pilgrim} isRemoving={false} onRemove={vi.fn()} />, {
      wrapper: await intlWrapper('ar'),
    });
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent(
      'لا يمكن حذف هذا المسافر من هذه الرحلة، لأنه ضمن حجز مؤكد. عدّل حجز المسافر بدلاً من ذلك.',
    );
  });
});

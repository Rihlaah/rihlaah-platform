import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  TripPilgrimBookingCell,
  TripPilgrimRemoveAction,
} from '@/components/dashboard/TripPilgrimBooking';

import { intlWrapper } from '../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #636: a booked pilgrim cannot be removed from the trip page.

const BOOKED = { booking_pilgrim_id: 'bp-1', booking_number: 'RIH-1001', booking_id: 'booking-1' };
const UNBOOKED = { booking_pilgrim_id: null, booking_number: null, booking_id: null };
const BOOKED_MESSAGE = 'Deze pelgrim hoort bij boeking RIH-1001 — wijzig de boeking';

describe('TripPilgrimBookingCell', () => {
  it('shows a grey "zonder boeking" label without a booking', () => {
    render(<TripPilgrimBookingCell pilgrim={UNBOOKED} />, { wrapper });

    expect(screen.getByText('zonder boeking')).toHaveClass('text-gray-500');
  });

  it('links to the booking for a booked pilgrim', () => {
    render(<TripPilgrimBookingCell pilgrim={BOOKED} />, { wrapper });

    expect(screen.getByRole('link', { name: 'RIH-1001' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/boekingen/booking-1',
    );
  });
});

describe('TripPilgrimRemoveAction', () => {
  it('disables Verwijder for a booked pilgrim and shows the message with a booking link', () => {
    const onRemove = vi.fn();
    render(<TripPilgrimRemoveAction pilgrim={BOOKED} isRemoving={false} onRemove={onRemove} />, {
      wrapper,
    });

    const button = screen.getByRole('button', { name: 'Verwijder' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', BOOKED_MESSAGE);
    expect(screen.getByRole('link', { name: BOOKED_MESSAGE })).toHaveAttribute(
      'href',
      '/dashboard/organisator/boekingen/booking-1',
    );
    fireEvent.click(button);
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('lets a pilgrim without a booking be removed', () => {
    const onRemove = vi.fn();
    render(<TripPilgrimRemoveAction pilgrim={UNBOOKED} isRemoving={false} onRemove={onRemove} />, {
      wrapper,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Verwijder' }));

    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});

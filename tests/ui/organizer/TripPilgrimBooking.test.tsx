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
const BOOKED_TOOLTIP =
  'Het is niet mogelijk de pelgrim van deze reis te verwijderen, omdat de pelgrim in een bevestigde boeking zit. Wijzig in plaats daarvan de boeking van de pelgrim.';

describe('TripPilgrimBookingCell', () => {
  it('shows a grey "zonder boeking" label without a booking', () => {
    render(<TripPilgrimBookingCell pilgrim={UNBOOKED} />, { wrapper });

    expect(screen.getByText('zonder boeking')).toHaveClass('text-gray-500');
  });

  it('names a staff pilgrim without a booking "Reismedewerker" (#869)', () => {
    render(<TripPilgrimBookingCell pilgrim={{ ...UNBOOKED, is_staff: true }} />, { wrapper });

    expect(screen.getByText('Reismedewerker')).toBeInTheDocument();
    expect(screen.queryByText('zonder boeking')).not.toBeInTheDocument();
  });

  it('keeps the booking link of a staff pilgrim with a booking (#869)', () => {
    render(<TripPilgrimBookingCell pilgrim={{ ...BOOKED, is_staff: true }} />, { wrapper });

    expect(screen.getByRole('link', { name: 'RIH-1001' })).toBeInTheDocument();
    expect(screen.queryByText('Reismedewerker')).not.toBeInTheDocument();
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
  it('#650: greys out Verwijder for a booked pilgrim with a tooltip instead of a line', () => {
    const onRemove = vi.fn();
    render(<TripPilgrimRemoveAction pilgrim={BOOKED} isRemoving={false} onRemove={onRemove} />, {
      wrapper,
    });

    const button = screen.getByRole('button', { name: 'Verwijder' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription(BOOKED_TOOLTIP);
    expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent(BOOKED_TOOLTIP);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    fireEvent.click(button);
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('#650: opens the tooltip on a tap (touch screens have no hover)', () => {
    render(<TripPilgrimRemoveAction pilgrim={BOOKED} isRemoving={false} onRemove={vi.fn()} />, {
      wrapper,
    });

    const tooltip = screen.getByRole('tooltip', { hidden: true });
    expect(tooltip).toHaveClass('hidden');

    fireEvent.click(screen.getByRole('button', { name: 'Verwijder' }));

    expect(tooltip).toHaveClass('block');
  });

  it('#650: floats the tooltip over the table so its scroll box cannot clip it', () => {
    render(<TripPilgrimRemoveAction pilgrim={BOOKED} isRemoving={false} onRemove={vi.fn()} />, {
      wrapper,
    });
    const tooltip = screen.getByRole('tooltip', { hidden: true });

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Verwijder' }));

    expect(tooltip).toHaveClass('block');
    expect(tooltip.style.position).toBe('fixed');

    fireEvent.mouseLeave(screen.getByRole('button', { name: 'Verwijder' }));

    expect(tooltip).toHaveClass('hidden');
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

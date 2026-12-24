import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import BookingAmendmentButton from '@/components/organizer/booking-amendment/BookingAmendmentButton';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// Card #646 §1, #814 (test plan G1/G2): only a cancelled booking is closed, with the explanation.

const wrapper = await intlWrapper('nl');

function renderButton(trip: Record<string, string>, bookingStatus = 'confirmed') {
  const onOpen = vi.fn();
  const booking = { booking_status: bookingStatus, trip: { end_date: '2099-12-31', ...trip } };
  render(<BookingAmendmentButton booking={booking} onOpen={onOpen} />, { wrapper });
  return { onOpen, button: screen.getByRole('button', { name: 'Boeking wijzigen' }) };
}

describe('BookingAmendmentButton', () => {
  it('opens the wizard for a booking on a trip that has not departed', () => {
    const { onOpen, button } = renderButton({ start_date: '2099-01-01' });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('booking-amend-blocked')).not.toBeInTheDocument();
  });

  it.each([
    ['G1: has departed', { start_date: '2020-01-01' }],
    ['ended', { start_date: '2020-01-01', end_date: '2020-01-15' }],
    ['G2: is archived', { start_date: '2099-01-01', status: 'archived' }],
  ])('opens the wizard when the trip %s', (_label, trip) => {
    const { onOpen, button } = renderButton(trip);
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('booking-amend-blocked')).not.toBeInTheDocument();
  });

  it('is disabled for a cancelled booking', () => {
    const { button } = renderButton({ start_date: '2099-01-01' }, 'cancelled');
    expect(button).toBeDisabled();
    expect(screen.getByTestId('booking-amend-blocked')).toHaveTextContent('geannuleerd');
  });
});

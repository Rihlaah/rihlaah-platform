import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import BookingAmendmentButton from '@/components/organizer/booking-amendment/BookingAmendmentButton';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// Card #646 §1, test plan G1/G2: the button is disabled with the explanation.

const wrapper = await intlWrapper('nl');

const LOCKED = 'De reis is vertrokken; boekingen kunnen niet meer gewijzigd worden';

function renderButton(trip: Record<string, string>, bookingStatus = 'confirmed') {
  const onOpen = vi.fn();
  render(
    <BookingAmendmentButton
      booking={{ booking_status: bookingStatus, trip: { end_date: '2099-12-31', ...trip } }}
      onOpen={onOpen}
    />,
    { wrapper },
  );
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

  it('G1: is disabled with the text when the trip has departed', () => {
    const { button } = renderButton({ start_date: '2020-01-01' });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(LOCKED);
  });

  it('G2: is disabled with the same text when the trip is archived', () => {
    const { button } = renderButton({ start_date: '2099-01-01', status: 'archived' });
    expect(button).toBeDisabled();
    expect(screen.getByTestId('booking-amend-blocked')).toHaveTextContent(LOCKED);
  });

  it('is disabled for a cancelled booking', () => {
    const { button } = renderButton({ start_date: '2099-01-01' }, 'cancelled');
    expect(button).toBeDisabled();
    expect(screen.getByTestId('booking-amend-blocked')).toHaveTextContent('geannuleerd');
  });
});

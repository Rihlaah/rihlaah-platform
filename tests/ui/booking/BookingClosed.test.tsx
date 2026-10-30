import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import BookingClosed from '@/components/public/BookingClosed';

// Card #563: a departed trip, or one whose booking the organizer switched off,
// shows this org-branded page instead of the booking form or the 404.
function renderClosed() {
  return render(
    <BookingClosed
      tripName="Umrah juni"
      organization={{ company_name: 'Demo Travels', email: null, phone: null }}
      branding={{ branding_button_color: '#123456' }}
    />,
  );
}

describe('BookingClosed (card #563)', () => {
  it('says booking is closed', () => {
    renderClosed();

    expect(screen.getByRole('heading', { name: 'Boeken is gesloten' })).toBeInTheDocument();
  });

  it('names the trip', () => {
    renderClosed();

    expect(screen.getByRole('heading', { name: 'Umrah juni' })).toBeInTheDocument();
  });

  it('offers no booking form and no call to action', () => {
    renderClosed();

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ga naar website' })).not.toBeInTheDocument();
  });
});

import { describe, expect, it } from 'vitest';

import { translateBookingMessage } from '@/lib/i18n/booking-messages';
import { dutchText } from '@/lib/i18n/dutch-text';
import { translatorFor } from '@/lib/i18n/server/translator';

describe('translateBookingMessage', () => {
  it('keeps a Dutch sentence in Dutch', () => {
    const message = 'Deze reis is uitverkocht.';
    expect(translateBookingMessage(message, dutchText('bookings'))).toBe(message);
  });

  it('shows a known sentence in the reader language', async () => {
    const english = await translatorFor('en', 'bookings');
    expect(translateBookingMessage('Deze reis is uitverkocht.', english)).toBe(
      'This trip is sold out.',
    );
    expect(translateBookingMessage('Boekingsgegevens laden mislukt', english)).toBe(
      'Could not load the booking details',
    );
  });

  it('passes a raw technical error through unchanged', async () => {
    const arabic = await translatorFor('ar', 'bookings');
    expect(translateBookingMessage('duplicate key value violates', arabic)).toBe(
      'duplicate key value violates',
    );
  });
});

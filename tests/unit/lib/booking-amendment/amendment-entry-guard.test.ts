import { describe, expect, it } from 'vitest';

import {
  AMENDMENT_IN_PROGRESS_TEXT,
  BOOKING_CANCELLED_TEXT,
  errorText,
  refusalText,
  warningText,
} from '@/lib/booking-amendment/amendment-copy';
import { amendmentBlockReason } from '@/lib/booking-amendment/amendment-entry-guard';

describe('amendmentBlockReason', () => {
  it.each(['confirmed', 'pending'])('allows a %s booking', (status) => {
    expect(amendmentBlockReason({ booking_status: status })).toBeNull();
  });

  it('#814: does not look at the dates or the status of the trip', () => {
    const trips = [
      { start_date: '2020-01-01', end_date: '2099-01-01', status: 'active' },
      { start_date: '2020-01-01', end_date: '2020-01-15', status: 'active' },
      { start_date: '2099-01-01', end_date: '2099-01-15', status: 'archived' },
    ];
    for (const trip of trips) {
      const booking = { booking_status: 'confirmed', trip };
      expect(amendmentBlockReason(booking)).toBeNull();
    }
  });

  it('blocks a cancelled booking', () => {
    expect(amendmentBlockReason({ booking_status: 'cancelled' })).toBe(BOOKING_CANCELLED_TEXT);
  });
});

describe('amendment copy', () => {
  it('words the API refusal codes itself and falls back to the server text', () => {
    expect(refusalText('BOOKING_CANCELLED', 'x')).toBe(BOOKING_CANCELLED_TEXT);
    expect(refusalText('AMENDMENT_IN_PROGRESS', null)).toBe(AMENDMENT_IN_PROGRESS_TEXT);
    expect(refusalText('SOMETHING_ELSE', 'Servertekst')).toBe('Servertekst');
    expect(refusalText(null, null)).toContain('fout opgetreden');
  });

  it('has a Dutch text for every preview warning and error code of the card', () => {
    const warnings = [
      { code: 'ROOM_ASSIGNMENT_LOST', persons: ['Fatima Zahra Amrani'] },
      {
        code: 'EXTRAS_OF_REMOVED_PERSON',
        person: 'Leila',
        extras: [{ name: 'Bagage', quantity: 2 }],
      },
      { code: 'EXTRAS_EXCEED_PERSONS' },
      { code: 'DISCOUNT_REMOVED_PAY_MORE' },
      { code: 'EXTRAS_NOT_IN_NEW_TRIP', extras: ['Luchthaventransfer'] },
      { code: 'DISCOUNT_REMOVED_NEW_TRIP' },
    ];
    for (const issue of warnings) {
      expect(warningText(issue)).not.toContain(issue.code);
    }
    expect(warningText(warnings[1])).toBe(
      "Deze extra's horen bij een verwijderde persoon (Leila): 2× Bagage.",
    );
    const errors = [
      'DISCOUNT_INVALID',
      'DISCOUNT_EXPIRED',
      'DISCOUNT_EXHAUSTED',
      'ROOM_TYPE_REQUIRED',
      'MAIN_BOOKER_REQUIRED',
      'MAIN_BOOKER_EMAIL_REQUIRED',
      'NO_CHANGES',
    ];
    for (const code of errors) {
      expect(errorText({ code, persons: ['Hanan'] })).not.toContain(code);
    }
    expect(errorText({ code: 'DISCOUNT_EXPIRED' })).toBe('Deze kortingscode is verlopen.');
  });
});

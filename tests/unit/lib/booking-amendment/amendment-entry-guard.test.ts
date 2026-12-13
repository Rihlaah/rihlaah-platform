import { describe, expect, it } from 'vitest';

import {
  AMENDMENT_IN_PROGRESS_TEXT,
  errorText,
  refusalText,
  TRIP_LOCKED_TEXT,
  warningText,
} from '@/lib/booking-amendment/amendment-copy';
import { amendmentBlockReason } from '@/lib/booking-amendment/amendment-entry-guard';

const NOW = new Date('2026-11-30T10:00:00Z');

function booking(
  trip: { start_date?: string; end_date?: string; status?: string },
  status = 'confirmed',
) {
  return { booking_status: status, trip: { end_date: '2027-12-31', ...trip } };
}

describe('amendmentBlockReason', () => {
  it('allows a booking on a trip that has not started', () => {
    expect(amendmentBlockReason(booking({ start_date: '2026-12-30' }), NOW)).toBeNull();
  });

  it('G1: blocks when the trip starts today (Europe/Amsterdam)', () => {
    expect(amendmentBlockReason(booking({ start_date: '2026-11-30' }), NOW)).toBe(
      'De reis is vertrokken; boekingen kunnen niet meer gewijzigd worden',
    );
  });

  it('G2: blocks an archived trip with the same text', () => {
    const archived = booking({ start_date: '2026-12-30', status: 'archived' });
    expect(amendmentBlockReason(archived, NOW)).toBe(TRIP_LOCKED_TEXT);
  });

  it('blocks a cancelled booking', () => {
    const cancelled = booking({ start_date: '2026-12-30' }, 'cancelled');
    expect(amendmentBlockReason(cancelled, NOW)).toContain('geannuleerd');
  });
});

describe('amendment copy', () => {
  it('words the API refusal codes itself and falls back to the server text', () => {
    expect(refusalText('TRIP_DEPARTED', 'x')).toBe(TRIP_LOCKED_TEXT);
    expect(refusalText('TRIP_ARCHIVED', null)).toBe(TRIP_LOCKED_TEXT);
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

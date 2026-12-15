import { describe, expect, it } from 'vitest';

import { API_ERROR_CODES, type ApiErrorCode, apiErrorCode } from '@/lib/helpers/api-error';
import { translatorFor } from '@/lib/i18n/server/translator';

import enBookings from '../../../../src/lib/i18n/messages/en/bookings.json';
import nlBookings from '../../../../src/lib/i18n/messages/nl/bookings.json';
import nlPilgrims from '../../../../src/lib/i18n/messages/nl/pilgrims.json';

const codes = Object.keys(API_ERROR_CODES) as ApiErrorCode[];

describe('API_ERROR_CODES catalog', () => {
  it('keeps the Dutch sentence of every code in the nl catalog', () => {
    expect(Object.keys(nlBookings.apiErrors).sort()).toEqual([...codes].sort());
    for (const code of codes) {
      expect(API_ERROR_CODES[code].message).toBe(nlBookings.apiErrors[code]);
    }
  });

  it('has an English sentence for every code', () => {
    for (const code of codes) {
      expect(enBookings.apiErrors[code].length).toBeGreaterThan(0);
    }
  });

  it('matches the sentences of the extras codes under pilgrims.bookingExtras.errors', () => {
    const extrasErrors = nlPilgrims.bookingExtras.errors as Record<string, string>;
    for (const [code, text] of Object.entries(extrasErrors)) {
      if (code !== 'fallback') {
        expect(nlBookings.apiErrors[code as ApiErrorCode]).toBe(text);
      }
    }
  });

  it('answers in the language of the translator', async () => {
    const translate = await translatorFor('en', 'bookings.apiErrors');
    const response = apiErrorCode('TRIP_SOLD_OUT', { translate });
    expect(await response.json()).toEqual({
      code: 'TRIP_SOLD_OUT',
      error: 'This trip is sold out.',
    });
  });

  it('answers in Dutch without a translator', async () => {
    const response = apiErrorCode('TRIP_SOLD_OUT');
    expect((await response.json()).error).toBe('Deze reis is uitverkocht.');
  });
});

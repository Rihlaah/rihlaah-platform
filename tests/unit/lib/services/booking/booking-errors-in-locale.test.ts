// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { getBookingErrorsInLocale } from '@/lib/services/booking/request-booking-errors';

// Card #756: the site API decides the language itself (Accept-Language and the
// organisation default, never a cookie) and gets the same coded answers.

const HTTP_CONFLICT = 409;

describe('getBookingErrorsInLocale', () => {
  it('answers a table code in the language it is given', async () => {
    const errors = await getBookingErrorsInLocale('en');
    const response = errors.codeResponse('TRIP_NOT_BOOKABLE');

    expect(errors.locale).toBe('en');
    expect(response.status).toBe(HTTP_CONFLICT);
    expect(await response.json()).toEqual({
      code: 'TRIP_NOT_BOOKABLE',
      error: 'This trip cannot be booked at the moment.',
    });
  });

  it('answers Dutch for Dutch', async () => {
    const errors = await getBookingErrorsInLocale('nl');
    const body = await errors.codeResponse('TRIP_NOT_BOOKABLE').json();

    expect(body.code).toBe('TRIP_NOT_BOOKABLE');
    expect(body.error).not.toBe('This trip cannot be booked at the moment.');
  });
});

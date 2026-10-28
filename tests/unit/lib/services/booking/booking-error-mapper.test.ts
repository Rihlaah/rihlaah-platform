import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mapBookingErrorToResponse } from '@/lib/services/booking/booking-error-mapper';
import {
  BookingConflictError,
  BookingNotFoundError,
  BookingRefusalError,
  BookingRpcError,
  BookingValidationError,
} from '@/lib/services/booking/booking-errors';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const GENERIC_MESSAGE = 'Er is een fout opgetreden. Probeer het later opnieuw.';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('mapBookingErrorToResponse (card #297, #449)', () => {
  it('answers a refusal with its code, Dutch sentence, status and extra fields', async () => {
    const response = mapBookingErrorToResponse(
      new BookingRefusalError('PRICE_CHANGED', { new_total_cents: 123400 }),
      'booking/create',
    );

    expect(response.status).toBe(HTTP_CONFLICT);
    expect(await response.json()).toEqual({
      code: 'PRICE_CHANGED',
      error: 'De prijs van deze reis is gewijzigd. Controleer uw boeking en bevestig opnieuw.',
      new_total_cents: 123400,
    });
  });

  it('answers BOOKING_NOT_FOUND with the Dutch sentence instead of the internal message', async () => {
    const response = mapBookingErrorToResponse(
      new BookingNotFoundError('Booking not found'),
      'booking/checkout',
    );

    expect(response.status).toBe(HTTP_NOT_FOUND);
    expect(await response.json()).toEqual({
      code: 'BOOKING_NOT_FOUND',
      error:
        'Boeking niet gevonden. Probeer het opnieuw of neem contact op met de reisorganisatie.',
    });
  });

  it('never leaks an RPC message and answers the generic 500', async () => {
    const response = mapBookingErrorToResponse(
      new BookingRpcError('duplicate key value violates unique constraint'),
      'booking/create',
    );

    expect(response.status).toBe(HTTP_INTERNAL_SERVER_ERROR);
    expect(await response.json()).toEqual({ code: 'INTERNAL', error: GENERIC_MESSAGE });
  });

  it('answers an unknown throwable with the generic 500', async () => {
    const response = mapBookingErrorToResponse(new Error('boom'), 'booking/create');

    expect(response.status).toBe(HTTP_INTERNAL_SERVER_ERROR);
    expect(await response.json()).toEqual({ code: 'INTERNAL', error: GENERIC_MESSAGE });
  });

  it('keeps the pilgrim-facing message of validation and conflict errors next to a code', async () => {
    const validation = mapBookingErrorToResponse(
      new BookingValidationError('Vul een geldig e-mailadres in.'),
      'booking/create',
    );
    const conflict = mapBookingErrorToResponse(
      new BookingConflictError('Er staat al een boeking open.'),
      'booking/create',
    );

    expect(validation.status).toBe(HTTP_BAD_REQUEST);
    expect(await validation.json()).toEqual({
      code: 'VALIDATION_FAILED',
      error: 'Vul een geldig e-mailadres in.',
    });
    expect(conflict.status).toBe(HTTP_CONFLICT);
    expect(await conflict.json()).toEqual({
      code: 'CONFLICT',
      error: 'Er staat al een boeking open.',
    });
  });
});

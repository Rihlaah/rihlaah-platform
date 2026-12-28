import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import {
  BookingRefusalError,
  BookingRpcError,
  BookingUpstreamError,
  BookingValidationError,
} from '@/lib/services/booking/booking-errors';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #703: the public booking routes answer in the language of the request.
// Which language a request has (custom template page = Dutch, default page =
// the visitor's) is decided in resolveRequestAppLocale and tested there; these
// cases give every route each language and read the sentences from the catalog.

const requestLocaleMock = vi.hoisted(() => vi.fn<() => Promise<EnabledLocale>>());
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: requestLocaleMock,
}));

const createBookingMock = vi.fn();
const processCheckoutMock = vi.fn();
const discardPendingBookingMock = vi.fn();

// Card #756: public pages are on for these cases; a plain function survives every mock reset.
vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: async () => false,
}));

vi.mock('@/lib/services/booking/open-booking-guard', () => ({
  supersedeOpenBookingsForEmail: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/lib/services/booking/booking-create-service', () => ({
  createBooking: createBookingMock,
}));
vi.mock('@/lib/services/booking/booking-checkout-service', () => ({
  processCheckout: processCheckoutMock,
}));
vi.mock('@/lib/services/booking/pending-booking-service', () => ({
  discardPendingBooking: discardPendingBookingMock,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn().mockResolvedValue(undefined) }));

const LOCALES: EnabledLocale[] = ['nl', 'en', 'ar'];

const validCreateBody = {
  organization_id: '11111111-1111-4111-8111-111111111111',
  trip_id: '22222222-2222-4222-8222-222222222222',
  payment_method: 'full',
  payment_provider: 'ideal',
  pilgrims_count: 1,
  main_booker: {
    first_name: 'Fatima',
    last_name: 'Al-Zahra',
    emailadres: 'fatima@example.com',
    phone: '0612345678',
    address: 'Teststraat 1',
    postal_code: '1234 AB',
    city: 'Amsterdam',
    land: 'Nederland',
    date_of_birth: '1990-01-01',
    aanhef: 'mevrouw',
  },
  room_selection: [
    {
      room_type_count_id: '33333333-3333-4333-8333-333333333333',
      room_type_label: 'Tweepersoonskamer',
      quantity: 1,
      occupancy: 1,
    },
  ],
  extras_selection: [],
  calculated_amounts: { subtotal: 2500, discount: 0, total: 2500 },
};

let ipCounter = 0;
function uniqueIp(): string {
  ipCounter += 1;
  return `10.9.0.${ipCounter}`;
}

function postRequest(url: string, body: unknown): NextRequest {
  return new NextRequest(`https://preview.test${url}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp() },
    body: JSON.stringify(body),
  });
}

async function callCreate(body: unknown = validCreateBody) {
  const { POST } = await import('@/app/api/booking/create/route');
  return POST(postRequest('/api/booking/create', body));
}

async function callCheckout() {
  const { POST } = await import('@/app/api/booking/[bookingId]/checkout/route');
  return POST(postRequest('/api/booking/bk-1/checkout', { payment_method: 'full' }), {
    params: Promise.resolve({ bookingId: 'bk-1' }),
  });
}

async function callDiscard() {
  const { POST } = await import('@/app/api/booking/pending/discard/route');
  return POST(postRequest('/api/booking/pending/discard', {}));
}

async function sentenceOf(locale: EnabledLocale, key: string, values?: Record<string, unknown>) {
  const translate = await translatorFor(locale);
  return translate(key, values as Record<string, string | number> | undefined);
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  createBookingMock.mockReset();
  processCheckoutMock.mockReset();
  discardPendingBookingMock.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('booking routes answer in the language of the request (card #703)', () => {
  it.each(LOCALES)('answers a refusal code in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);
    createBookingMock.mockRejectedValue(new BookingRefusalError('TRIP_SOLD_OUT'));

    const body = await (await callCreate()).json();

    expect(body.code).toBe('TRIP_SOLD_OUT');
    expect(body.error).toBe(await sentenceOf(locale, 'bookings.apiErrors.TRIP_SOLD_OUT'));
  });

  it('keeps the Dutch sentence of a refusal for a Dutch request', async () => {
    requestLocaleMock.mockResolvedValue('nl');
    createBookingMock.mockRejectedValue(new BookingRefusalError('TRIP_SOLD_OUT'));

    const body = await (await callCreate()).json();

    expect(body).toEqual({ code: 'TRIP_SOLD_OUT', error: 'Deze reis is uitverkocht.' });
  });

  it.each(LOCALES)('answers a validation refusal with a catalog key in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);
    createBookingMock.mockRejectedValue(
      new BookingValidationError({ key: 'public.apiMessages.chooseRoom' }),
    );

    const response = await callCreate();
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.code).toBe('VALIDATION_FAILED');
    expect(body.error).toBe(await sentenceOf(locale, 'public.apiMessages.chooseRoom'));
  });

  it.each(LOCALES)('fills the values of a refusal sentence in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);
    createBookingMock.mockRejectedValue(
      new BookingValidationError({
        key: 'public.apiMessages.placesMismatch',
        values: { selected: 3, needed: 2 },
      }),
    );

    const body = await (await callCreate()).json();

    expect(body.error).toBe(
      await sentenceOf(locale, 'public.apiMessages.placesMismatch', { selected: 3, needed: 2 }),
    );
    expect(body.error).toMatch(/3/);
  });

  it.each(LOCALES)(
    'answers an invalid create body with the table sentence in %s',
    async (locale) => {
      requestLocaleMock.mockResolvedValue(locale);

      const response = await callCreate({ trip_id: 'not-a-uuid' });
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.error).toBe(await sentenceOf(locale, 'bookings.apiErrors.VALIDATION_FAILED'));
    },
  );

  it.each(LOCALES)('answers the generic error of an unknown failure in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);
    createBookingMock.mockRejectedValue(new Error('boom'));

    const body = await (await callCreate()).json();

    expect(body).toEqual({
      code: 'INTERNAL',
      error: await sentenceOf(locale, 'bookings.apiErrors.INTERNAL'),
    });
  });

  it.each(LOCALES)('names the error code of a failed save in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);
    createBookingMock.mockRejectedValue(new BookingRpcError('db detail', 'P0001'));

    const body = await (await callCreate()).json();

    expect(body.error).toBe(
      await sentenceOf(locale, 'public.apiMessages.saveFailedReference', { reference: 'P0001' }),
    );
    expect(body.error).toContain('P0001');
  });

  it.each(LOCALES)('answers the provider outage of the checkout in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);
    processCheckoutMock.mockRejectedValue(
      new BookingUpstreamError({ key: 'public.apiMessages.stripeUnavailable' }),
    );

    const body = await (await callCheckout()).json();

    expect(body.code).toBe('PROVIDER_UNAVAILABLE');
    expect(body.error).toBe(await sentenceOf(locale, 'public.apiMessages.stripeUnavailable'));
  });

  it.each(LOCALES)('hands the language of the request to the checkout in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);
    processCheckoutMock.mockResolvedValue({ url: 'https://pay.test/c', session_id: 'cs_1' });

    await callCheckout();

    expect(processCheckoutMock).toHaveBeenCalledWith(expect.objectContaining({ language: locale }));
  });

  it.each(LOCALES)('answers the pending-booking refusal in %s', async (locale) => {
    requestLocaleMock.mockResolvedValue(locale);
    discardPendingBookingMock.mockResolvedValue('payment_in_progress');

    const response = await callDiscard();
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body).toEqual({
      code: 'BOOKING_PAYMENT_IN_PROGRESS',
      error: await sentenceOf(locale, 'public.apiMessages.paymentInProgress'),
    });
  });

  it('keeps the Dutch sentences of the pending-booking answers for a Dutch request', async () => {
    requestLocaleMock.mockResolvedValue('nl');
    discardPendingBookingMock.mockResolvedValueOnce('payment_in_progress');
    discardPendingBookingMock.mockRejectedValueOnce(new Error('boom'));

    const refused = await (await callDiscard()).json();
    const failed = await (await callDiscard()).json();

    expect(refused.error).toBe(
      'Voor deze boeking loopt al een betaling. Neem contact op met de reisorganisatie.',
    );
    expect(failed).toEqual({
      code: 'INTERNAL_ERROR',
      error: 'Er is een fout opgetreden. Probeer het later opnieuw.',
    });
  });

  it('answers Dutch when the language of the request cannot be resolved', async () => {
    requestLocaleMock.mockRejectedValue(new Error('no request scope'));
    createBookingMock.mockRejectedValue(new BookingRefusalError('TRIP_SOLD_OUT'));

    const body = await (await callCreate()).json();

    expect(body.error).toBe('Deze reis is uitverkocht.');
  });
});

describe('rate-limit answer', () => {
  it('keeps the Dutch sentence byte for byte', async () => {
    const { rateLimitedResponse } = await import('@/lib/helpers/shared-rate-limit');

    const body = await rateLimitedResponse(42).json();

    expect(body.error).toBe('Te veel verzoeken. Probeer het over 42 seconden opnieuw.');
    expect(body.retry_after_seconds).toBe(42);
  });

  it.each(['en', 'ar'] as const)('answers in %s with the seconds filled in', async (locale) => {
    const { rateLimitedResponse } = await import('@/lib/helpers/shared-rate-limit');
    const translate = await translatorFor(locale);

    const body = await rateLimitedResponse(42, translate).json();

    expect(body.error).toBe(
      await sentenceOf(locale, 'public.apiMessages.rateLimitedRetry', { seconds: 42 }),
    );
    expect(body.error).toContain('42');
    expect(body.code).toBe('RATE_LIMITED');
  });
});

// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { validateBody } from '@/lib/helpers/api-validation';
import { serializePublicPageContext } from '@/lib/i18n/public-page-context';
import { translatorFor } from '@/lib/i18n/server/translator';
import { checkoutSchema, saveDraftSchema, updatePaymentMethodSchema } from '@/lib/validations';

import type { PublicPageContext } from '@/lib/i18n/public-page-context';

// Card #703: which language a call to these routes gets, with the REAL
// language decision (only the request, the organisation and its template are
// faked). A call from the booking page of an organisation with a custom
// checkout template stays Dutch whatever the visitor's language, byte for byte
// as before; the two token pages (profile completion, passport update) are
// Rihlaah's own pages for every organisation, so their calls follow the page.

const request = vi.hoisted(() => ({
  headers: new Headers(),
  organization: vi.fn(),
  settings: vi.fn(),
}));

vi.mock('next/headers', () => ({
  headers: async () => request.headers,
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));
vi.mock('@/lib/repositories/locale/organization-locale-repository', () => ({
  findOrganizationLocaleBySlug: request.organization,
  findOrganizationLocaleByBooking: request.organization,
  findOrganizationLocaleByPayment: request.organization,
  findOrganizationLocaleByCompletionToken: request.organization,
  findOrganizationLocaleByPassportUpdateToken: request.organization,
}));
vi.mock('@/lib/services/booking/fetch-org-page-settings', () => ({
  fetchOrgPageSettings: request.settings,
}));
vi.mock('@/lib/helpers/shared-rate-limit', () => ({
  consumeSharedRateLimit: vi.fn().mockResolvedValue({ allowed: true }),
  rateLimitedResponse: vi.fn(),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/services/booking/booking-checkout-service', () => ({ processCheckout: vi.fn() }));
vi.mock('@/lib/services/booking/booking-payment-method-service', () => ({
  updateBookingPaymentProvider: vi.fn(),
}));
vi.mock('@/lib/services/booking/booking-draft-service', () => ({
  saveDraft: vi.fn(),
  uploadDraft: vi.fn(),
}));
vi.mock('@/lib/services/pilgrim/passport-update-submit-service', () => ({
  submitPassportUpdate: vi.fn(),
}));

const { POST: checkoutRoute } = await import('@/app/api/booking/[bookingId]/checkout/route');
const { PATCH: paymentMethodRoute } =
  await import('@/app/api/booking/[bookingId]/payment-method/route');
const { POST: saveDraftRoute } = await import('@/app/api/booking/save-draft/route');
const { POST: passportUpdateRoute } = await import('@/app/api/public/passport-update/route');

const BOOKING_ID = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const PASSPORT_TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';
const CUSTOM_TEMPLATES = ['celebrity-holidays-hajj', 'demo-travels'];

function organizationWith(checkoutTemplate: string | null) {
  request.organization.mockResolvedValue({ organizationId: 'org-1', defaultLocale: null });
  request.settings.mockResolvedValue({ checkoutTemplate });
}

function fromPage(context: PublicPageContext, languageHeader: Record<string, string>) {
  request.headers = new Headers({
    'x-rihlaah-public-page': serializePublicPageContext(context),
    ...languageHeader,
  });
}

const BOOKING_PAGE: PublicPageContext = { kind: 'booking-result', bookingId: BOOKING_ID };
const ARABIC = { 'x-app-locale': 'ar' };

let ipCounter = 0;
function jsonRequest(url: string, method: string, body: unknown): NextRequest {
  ipCounter += 1;
  return new NextRequest(`https://preview.test${url}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.7.0.${ipCounter}` },
    body: JSON.stringify(body),
  });
}

async function checkoutAnswer(body: unknown) {
  const response = await checkoutRoute(
    jsonRequest(`/api/booking/${BOOKING_ID}/checkout`, 'POST', body),
    {
      params: Promise.resolve({ bookingId: BOOKING_ID }),
    },
  );
  return { status: response.status, body: await response.json() };
}

async function paymentMethodAnswer(body: unknown) {
  const response = await paymentMethodRoute(
    jsonRequest(`/api/booking/${BOOKING_ID}/payment-method`, 'PATCH', body),
    { params: Promise.resolve({ bookingId: BOOKING_ID }) },
  );
  return { status: response.status, body: await response.json() };
}

async function developAnswer(schema: Parameters<typeof validateBody>[0], body: unknown) {
  const result = validateBody(schema, body);
  if (result.success) {
    throw new Error('the body must be invalid');
  }
  return { status: result.response.status, body: await result.response.json() };
}

async function arabicInvalidRequest() {
  return (await translatorFor('ar'))('common.server.errors.invalidRequestData');
}

const BAD_CHECKOUT = { payment_method: 'nonsense' };
const BAD_PAYMENT_METHOD = { payment_provider: 'nonsense' };

beforeEach(() => {
  request.headers = new Headers();
  request.organization.mockReset();
  request.settings.mockReset();
});

describe.each(CUSTOM_TEMPLATES)('a call from the booking page of the %s template', (template) => {
  beforeEach(() => {
    organizationWith(template);
    fromPage(BOOKING_PAGE, ARABIC);
  });

  it('keeps the checkout answer exactly as it was, even for an Arabic visitor', async () => {
    expect(await checkoutAnswer(BAD_CHECKOUT)).toEqual(
      await developAnswer(checkoutSchema, BAD_CHECKOUT),
    );
  });

  it('keeps the payment-method answer exactly as it was, even for an Arabic visitor', async () => {
    expect(await paymentMethodAnswer(BAD_PAYMENT_METHOD)).toEqual(
      await developAnswer(updatePaymentMethodSchema, BAD_PAYMENT_METHOD),
    );
  });
});

describe('a call from the booking page of the default template', () => {
  beforeEach(() => {
    organizationWith('basic');
    fromPage(BOOKING_PAGE, ARABIC);
  });

  it('answers the checkout validation in the language of the visitor', async () => {
    const { status, body } = await checkoutAnswer(BAD_CHECKOUT);

    expect(status).toBe(400);
    expect(body.error).toBe(await arabicInvalidRequest());
    expect(body.error).not.toBe('Invalid request data');
  });

  it('answers the payment-method validation in the language of the visitor', async () => {
    const { body } = await paymentMethodAnswer(BAD_PAYMENT_METHOD);

    expect(body.error).toBe(await arabicInvalidRequest());
  });

  it('keeps the field details of the validation unchanged', async () => {
    const { body } = await checkoutAnswer(BAD_CHECKOUT);

    expect(body.details).toEqual((await developAnswer(checkoutSchema, BAD_CHECKOUT)).body.details);
  });
});

describe('a call from a page without a known organisation or language', () => {
  it('keeps the checkout answer as it was', async () => {
    request.headers = new Headers();

    expect(await checkoutAnswer(BAD_CHECKOUT)).toEqual(
      await developAnswer(checkoutSchema, BAD_CHECKOUT),
    );
  });
});

describe('a call from the profile completion page', () => {
  // That page sends no Referer, so the proxy forwards no page: only the language header is left.
  function fromCompletionPage(languageHeader: Record<string, string>) {
    request.headers = new Headers({ 'accept-language': 'de-DE', ...languageHeader });
  }

  async function saveDraftAnswer() {
    const response = await saveDraftRoute(
      jsonRequest('/api/booking/save-draft', 'POST', { token: 'x' }),
    );
    return { status: response.status, body: await response.json() };
  }

  it.each(CUSTOM_TEMPLATES)(
    'follows the language of the page, also for an organisation with the %s template',
    async (template) => {
      organizationWith(template);
      fromCompletionPage(ARABIC);

      const { status, body } = await saveDraftAnswer();

      expect(status).toBe(400);
      expect(body.error).toBe(await arabicInvalidRequest());
    },
  );

  it('answers Dutch for a page language of Dutch', async () => {
    organizationWith('celebrity-holidays-hajj');
    fromCompletionPage({ 'x-app-locale': 'nl' });

    expect(await saveDraftAnswer()).toEqual(await developAnswer(saveDraftSchema, { token: 'x' }));
  });
});

describe('a call from the passport update page', () => {
  const PASSPORT_PAGE: PublicPageContext = { kind: 'passport-update-page', token: PASSPORT_TOKEN };

  async function passportUpdateAnswer() {
    const formData = new FormData();
    formData.append('token', 'not-a-token');
    const response = await passportUpdateRoute(
      new NextRequest('https://preview.test/api/public/passport-update', {
        method: 'POST',
        body: formData,
      }),
    );
    return { status: response.status, body: await response.json() };
  }

  it.each(CUSTOM_TEMPLATES)(
    'follows the language of the page, also for an organisation with the %s template',
    async (template) => {
      organizationWith(template);
      fromPage(PASSPORT_PAGE, ARABIC);

      const { status, body } = await passportUpdateAnswer();

      expect(status).toBe(400);
      expect(body.error).toBe(await arabicInvalidRequest());
    },
  );
});

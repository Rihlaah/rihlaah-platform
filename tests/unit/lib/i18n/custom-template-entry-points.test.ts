import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PUBLIC_PAGE_CONTEXT_HEADER,
  publicPageContextOf,
  publicPageContextOfReferer,
  serializePublicPageContext,
} from '@/lib/i18n/public-page-context';
import { decideRequestLocale } from '@/lib/i18n/request-locale';

// Card #703: an organisation with a custom checkout template gets Dutch pages
// and Dutch API answers whatever the visitor's cookie or browser says; an
// organisation with the default template gets the visitor's language. Every
// entry point of the public booking flow is listed here.

const mocks = vi.hoisted(() => ({
  bySlug: vi.fn(),
  byBooking: vi.fn(),
  byPayment: vi.fn(),
  settings: vi.fn(),
}));

vi.mock('@/lib/repositories/locale/organization-locale-repository', () => ({
  findOrganizationLocaleBySlug: mocks.bySlug,
  findOrganizationLocaleByBooking: mocks.byBooking,
  findOrganizationLocaleByPayment: mocks.byPayment,
}));
vi.mock('@/lib/services/booking/fetch-org-page-settings', () => ({
  fetchOrgPageSettings: mocks.settings,
}));

const { readPublicPageLocaleFacts } = await import('@/lib/i18n/server/public-page-locale');

const BOOKING_ID = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const PAYMENT_ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const APP_HOST = 'app.rihlaah.com';
const BOOKING_HOST = 'book.rihlaah.com';

interface EntryPoint {
  name: string;
  context: () => ReturnType<typeof publicPageContextOf>;
}

function pageContext(url: string) {
  const parsed = new URL(url, `https://${APP_HOST}`);
  return publicPageContextOf(parsed.pathname, parsed.searchParams);
}

const ENTRY_POINTS: EntryPoint[] = [
  { name: 'the booking page', context: () => pageContext('/book/acme/umrah-2027') },
  { name: 'its not-found page', context: () => pageContext('/book/acme/unknown-trip') },
  {
    name: 'the success page',
    context: () => pageContext(`/booking/success?booking_id=${BOOKING_ID}`),
  },
  {
    name: 'the cancel page',
    context: () => pageContext(`/booking/cancel?booking_id=${BOOKING_ID}`),
  },
  {
    name: 'the return page',
    context: () => pageContext(`/booking/return?booking_id=${BOOKING_ID}`),
  },
  { name: 'the pay page', context: () => pageContext(`/pay/${PAYMENT_ID}`) },
  {
    name: 'the checkout call',
    context: () => pageContext(`/api/booking/${BOOKING_ID}/checkout`),
  },
  {
    name: 'the payment method call',
    context: () => pageContext(`/api/booking/${BOOKING_ID}/payment-method`),
  },
  {
    name: 'the create booking call (through its page)',
    context: () => publicPageContextOfReferer(`https://${APP_HOST}/book/acme/umrah-2027`, APP_HOST),
  },
  {
    name: 'the discard call from a booking-host page',
    context: () =>
      publicPageContextOfReferer(`https://${BOOKING_HOST}/acme/umrah-2027`, BOOKING_HOST),
  },
  {
    name: 'a call made from the success page',
    context: () =>
      publicPageContextOfReferer(
        `https://${BOOKING_HOST}/acme/booking/success?booking_id=${BOOKING_ID}`,
        BOOKING_HOST,
      ),
  },
];

async function localeFor(entry: EntryPoint, signals: { cookie?: string; language?: string }) {
  const context = entry.context();
  const facts = await readPublicPageLocaleFacts(
    context ? serializePublicPageContext(context) : null,
  );
  return decideRequestLocale({
    cookieValue: signals.cookie,
    appLocaleHeader: null,
    acceptLanguage: signals.language ?? null,
    organizationDefault: facts.organizationDefault,
    signedIn: false,
    forceDutch: facts.forceDutch,
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  const organization = { organizationId: 'org-1', defaultLocale: 'ar' };
  mocks.bySlug.mockResolvedValue(organization);
  mocks.byBooking.mockResolvedValue(organization);
  mocks.byPayment.mockResolvedValue(organization);
});

describe.each(ENTRY_POINTS)('$name', (entry) => {
  it('knows its page', () => {
    expect(entry.context()).not.toBeNull();
  });

  it.each(['celebrity-holidays-hajj', 'demo-travels'])(
    'is Dutch for the %s template, whatever the cookie or browser says',
    async (template) => {
      mocks.settings.mockResolvedValue({ checkoutTemplate: template });
      expect(await localeFor(entry, { cookie: 'en', language: 'en-GB' })).toBe('nl');
      expect(await localeFor(entry, { cookie: 'ar' })).toBe('nl');
      expect(await localeFor(entry, { language: 'ar-SA,ar;q=0.9' })).toBe('nl');
    },
  );

  it('follows the visitor, then the organisation, on the default template', async () => {
    mocks.settings.mockResolvedValue({ checkoutTemplate: 'basic' });
    expect(await localeFor(entry, { cookie: 'en', language: 'nl-NL' })).toBe('en');
    expect(await localeFor(entry, { language: 'nl-NL' })).toBe('nl');
    expect(await localeFor(entry, { language: 'de-DE' })).toBe('ar');
  });
});

it('sets the context header under the name the request locale reads', () => {
  expect(PUBLIC_PAGE_CONTEXT_HEADER).toBe('x-rihlaah-public-page');
});

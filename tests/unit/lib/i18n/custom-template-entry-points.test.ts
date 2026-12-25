import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PUBLIC_PAGE_CONTEXT_HEADER,
  publicPageContextOf,
  publicPageContextOfReferer,
  serializePublicPageContext,
} from '@/lib/i18n/public-page-context';
import { decideRequestLocale } from '@/lib/i18n/request-locale';
import { privateLinkCookieName, privateLinkHandle } from '@/lib/private-link/link-cookie';
import { COMPLETE_PROFILE_LINK } from '@/lib/private-link/private-link-pages';

// Card #703: an organisation with a custom checkout template gets Dutch pages
// and Dutch API answers whatever the visitor's cookie or browser says; an
// organisation with the default template gets the visitor's language. Every
// entry point of the public booking flow is listed here.

const mocks = vi.hoisted(() => ({
  bySlug: vi.fn(),
  byBooking: vi.fn(),
  byPayment: vi.fn(),
  byCompletionToken: vi.fn(),
  byPassportToken: vi.fn(),
  settings: vi.fn(),
}));

vi.mock('@/lib/repositories/locale/organization-locale-repository', () => ({
  findOrganizationLocaleBySlug: mocks.bySlug,
  findOrganizationLocaleByBooking: mocks.byBooking,
  findOrganizationLocaleByPayment: mocks.byPayment,
  findOrganizationLocaleByCompletionToken: mocks.byCompletionToken,
  findOrganizationLocaleByPassportUpdateToken: mocks.byPassportToken,
}));
vi.mock('@/lib/services/booking/fetch-org-page-settings', () => ({
  fetchOrgPageSettings: mocks.settings,
}));

const { readPublicPageLocaleFacts } = await import('@/lib/i18n/server/public-page-locale');

const BOOKING_ID = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const PAYMENT_ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const APP_HOST = 'app.rihlaah.com';
const BOOKING_HOST = 'book.rihlaah.com';
const COMPLETION_TOKEN = '3b9f1c52-7d24-4e8a-9c61-5a0e2d7f8b13';
const PASSPORT_TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';

interface EntryPoint {
  name: string;
  context: () => ReturnType<typeof publicPageContextOf>;
}

function completionPageContext() {
  const link = privateLinkHandle(COMPLETION_TOKEN);
  const cookies = { [privateLinkCookieName(COMPLETE_PROFILE_LINK, link)]: COMPLETION_TOKEN };
  return publicPageContextOf(
    '/booking/complete-profile',
    new URLSearchParams({ link }),
    (name) => cookies[name],
  );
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
  mocks.byCompletionToken.mockResolvedValue(organization);
  mocks.byPassportToken.mockResolvedValue(organization);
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

// The profile completion and passport update pages are Rihlaah's own default
// pages for every organisation (card #703): even an organisation with a custom
// checkout template gets the visitor's language there, then its own default.
const TOKEN_PAGES: EntryPoint[] = [
  {
    name: 'the profile completion page',
    context: completionPageContext,
  },
  {
    name: 'the passport update page',
    context: () => pageContext(`/pelgrim/update-passport?token=${PASSPORT_TOKEN}`),
  },
  {
    name: 'a call made from the passport update page',
    context: () =>
      publicPageContextOfReferer(
        `https://${APP_HOST}/pelgrim/update-passport?token=${PASSPORT_TOKEN}`,
        APP_HOST,
      ),
  },
];

describe.each(TOKEN_PAGES)('$name', (entry) => {
  it('knows its page', () => {
    expect(entry.context()).not.toBeNull();
  });

  it.each(['basic', 'celebrity-holidays-hajj', 'demo-travels'])(
    'follows the visitor, then the organisation, on the %s template',
    async (template) => {
      mocks.settings.mockResolvedValue({ checkoutTemplate: template });
      expect(await localeFor(entry, { cookie: 'en', language: 'nl-NL' })).toBe('en');
      expect(await localeFor(entry, { cookie: 'ar' })).toBe('ar');
      expect(await localeFor(entry, { language: 'nl-NL' })).toBe('nl');
      expect(await localeFor(entry, { language: 'de-DE' })).toBe('ar');
    },
  );
});

// The profile completion page sends no Referer (its link is private), so its calls have no page
// context. They carry the language of the page in x-app-locale instead.
describe('a call made from the profile completion page', () => {
  it.each(['basic', 'celebrity-holidays-hajj', 'demo-travels'])(
    'is answered in the language of the page, on the %s template',
    async (template) => {
      mocks.settings.mockResolvedValue({ checkoutTemplate: template });
      const page: EntryPoint = { name: 'page', context: completionPageContext };
      const visitors = [
        { cookie: 'en', language: 'nl-NL' },
        { cookie: 'ar' },
        { language: 'nl-NL' },
        { language: 'de-DE' },
      ];
      for (const visitor of visitors) {
        const pageLocale = await localeFor(page, visitor);
        const callLocale = decideRequestLocale({
          cookieValue: visitor.cookie,
          appLocaleHeader: pageLocale,
          acceptLanguage: visitor.language ?? null,
          organizationDefault: null,
          signedIn: false,
          forceDutch: false,
        });
        expect(callLocale).toBe(pageLocale);
      }
    },
  );
});

it('sets the context header under the name the request locale reads', () => {
  expect(PUBLIC_PAGE_CONTEXT_HEADER).toBe('x-rihlaah-public-page');
});

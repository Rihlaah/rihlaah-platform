import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  publicPageContextOf,
  publicPageContextOfReferer,
  serializePublicPageContext,
} from '@/lib/i18n/public-page-context';
import { decideRequestLocale } from '@/lib/i18n/request-locale';
import { bookingHostAction } from '@/lib/utils/booking-domain-utils';

// Card #703: the public Hajj page of an organisation with its own skin (the
// Celebrity Holidays look) stays Dutch, LTR, whatever the cookie or browser
// says; the generic Hajj page follows the visitor, then the organisation.
// Every page entry point of the Hajj flow is listed here. The API calls are
// covered by tests/api/public/hajj-api-language.test.ts.

const mocks = vi.hoisted(() => ({ bySlug: vi.fn(), settings: vi.fn() }));

vi.mock('@/lib/repositories/locale/organization-locale-repository', () => ({
  findOrganizationLocaleBySlug: mocks.bySlug,
  findOrganizationLocaleByBooking: vi.fn(),
  findOrganizationLocaleByPayment: vi.fn(),
}));
vi.mock('@/lib/services/booking/fetch-org-page-settings', () => ({
  fetchOrgPageSettings: mocks.settings,
}));

const { readPublicPageLocaleFacts } = await import('@/lib/i18n/server/public-page-locale');

const APP_HOST = 'app.rihlaah.com';
const CUSTOM_HOST = 'product.celebrityhajj.nl';

interface EntryPoint {
  name: string;
  context: () => ReturnType<typeof publicPageContextOf>;
}

function pageContext(url: string) {
  const parsed = new URL(url, `https://${APP_HOST}`);
  return publicPageContextOf(parsed.pathname, parsed.searchParams);
}

// What proxy.ts does on a custom domain: rewrite /hadj/<season> onto
// /hadj/<org>/<season>, then name the organisation from the rewritten path.
function rewrittenContext(pathname: string) {
  const action = bookingHostAction(pathname, CUSTOM_HOST);
  return action.kind === 'rewrite' ? pageContext(action.path) : null;
}

const ENTRY_POINTS: EntryPoint[] = [
  { name: 'the information page', context: () => pageContext('/hadj/acme/hadj-2027') },
  { name: 'a sub-page of the season', context: () => pageContext('/hadj/acme/hadj-2027/gids') },
  {
    name: 'the old month link (permanent redirect)',
    context: () => pageContext('/hadj/acme/hadj-mei-2027'),
  },
  {
    name: 'its branded not-found page',
    context: () => pageContext('/hadj/acme/unknown-season'),
  },
  {
    name: 'the information page on the organisation’s own domain',
    context: () => rewrittenContext('/hadj/hadj-2027'),
  },
  {
    name: 'the registration call (through its page)',
    context: () => publicPageContextOfReferer(`https://${APP_HOST}/hadj/acme/hadj-2027`, APP_HOST),
  },
  {
    name: 'a draft or upload call from the organisation’s own domain',
    context: () => publicPageContextOfReferer(`https://${CUSTOM_HOST}/hadj/hadj-2027`, CUSTOM_HOST),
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

let originalCustomDomains: string | undefined;

beforeEach(() => {
  vi.resetAllMocks();
  originalCustomDomains = process.env.BOOKING_CUSTOM_DOMAINS;
  process.env.BOOKING_CUSTOM_DOMAINS = `${CUSTOM_HOST}=acme`;
  mocks.bySlug.mockResolvedValue({ organizationId: 'org-1', defaultLocale: 'ar' });
});

afterEach(() => {
  if (originalCustomDomains === undefined) {
    delete process.env.BOOKING_CUSTOM_DOMAINS;
  } else {
    process.env.BOOKING_CUSTOM_DOMAINS = originalCustomDomains;
  }
});

describe.each(ENTRY_POINTS)('$name', (entry) => {
  it('knows its Hajj page', () => {
    expect(entry.context()).toEqual({ kind: 'hajj-page', organizationSlug: 'acme' });
  });

  it.each(['celebrity-holidays-hajj', 'celebrity-holidays-hadj'])(
    'is Dutch for the %s skin, whatever the cookie or browser says',
    async (template) => {
      mocks.settings.mockResolvedValue({ checkoutTemplate: template });
      expect(await localeFor(entry, { cookie: 'en', language: 'en-GB' })).toBe('nl');
      expect(await localeFor(entry, { cookie: 'ar' })).toBe('nl');
      expect(await localeFor(entry, { language: 'ar-SA,ar;q=0.9' })).toBe('nl');
    },
  );

  it.each([null, 'basic', 'demo-travel', 'demo-travels', 'unknown-template'])(
    'follows the visitor, then the organisation, on the generic page (template %s)',
    async (template) => {
      mocks.settings.mockResolvedValue({ checkoutTemplate: template });
      expect(await localeFor(entry, { cookie: 'en', language: 'nl-NL' })).toBe('en');
      expect(await localeFor(entry, { language: 'nl-NL' })).toBe('nl');
      expect(await localeFor(entry, { language: 'de-DE' })).toBe('ar');
    },
  );
});

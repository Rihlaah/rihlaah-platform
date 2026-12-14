import { beforeEach, describe, expect, it, vi } from 'vitest';

import { serializePublicPageContext } from '@/lib/i18n/public-page-context';

// Card #703: the facts of a public page that the request locale needs: is it an
// organisation (custom) template (always Dutch), and what is the
// organisation's default language.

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
const ORGANIZATION = { organizationId: 'org-1', defaultLocale: 'ar' };

function bookingPage(slug = 'acme') {
  return serializePublicPageContext({ kind: 'booking-page', organizationSlug: slug });
}

function templateIs(checkoutTemplate: string | null) {
  mocks.settings.mockResolvedValue({ checkoutTemplate });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.bySlug.mockResolvedValue(ORGANIZATION);
  mocks.byBooking.mockResolvedValue(ORGANIZATION);
  mocks.byPayment.mockResolvedValue(ORGANIZATION);
  templateIs('basic');
});

describe('readPublicPageLocaleFacts', () => {
  it('has no facts outside a public organisation page', async () => {
    expect(await readPublicPageLocaleFacts(null)).toEqual({
      forceDutch: false,
      organizationDefault: null,
    });
    expect(mocks.bySlug).not.toHaveBeenCalled();
  });

  it('gives the default language of a default-template organisation', async () => {
    expect(await readPublicPageLocaleFacts(bookingPage())).toEqual({
      forceDutch: false,
      organizationDefault: 'ar',
    });
    expect(mocks.bySlug).toHaveBeenCalledWith('acme');
    expect(mocks.settings).toHaveBeenCalledWith('org-1');
  });

  it('forces Dutch on a custom checkout template', async () => {
    templateIs('demo-travels');
    expect(await readPublicPageLocaleFacts(bookingPage())).toMatchObject({ forceDutch: true });
  });

  it('finds the organisation of a result page through its booking', async () => {
    templateIs('celebrity-holidays-hajj');
    const context = serializePublicPageContext({ kind: 'booking-result', bookingId: BOOKING_ID });
    expect(await readPublicPageLocaleFacts(context)).toMatchObject({ forceDutch: true });
    expect(mocks.byBooking).toHaveBeenCalledWith(BOOKING_ID);
  });

  it('finds the organisation of a pay page through its payment', async () => {
    const context = serializePublicPageContext({ kind: 'payment-page', paymentId: PAYMENT_ID });
    expect(await readPublicPageLocaleFacts(context)).toEqual({
      forceDutch: false,
      organizationDefault: 'ar',
    });
    expect(mocks.byPayment).toHaveBeenCalledWith(PAYMENT_ID);

    templateIs('demo-travels');
    expect(await readPublicPageLocaleFacts(context)).toMatchObject({ forceDutch: true });
  });

  it('keeps a Hajj page translated when only the checkout has a template', async () => {
    templateIs('demo-travels');
    const context = serializePublicPageContext({ kind: 'hajj-page', organizationSlug: 'acme' });
    expect(await readPublicPageLocaleFacts(context)).toMatchObject({ forceDutch: false });
  });

  it('forces Dutch on a Hajj page with the template skin', async () => {
    templateIs('celebrity-holidays-hajj');
    const context = serializePublicPageContext({ kind: 'hajj-page', organizationSlug: 'acme' });
    expect(await readPublicPageLocaleFacts(context)).toMatchObject({ forceDutch: true });
  });

  it('treats an unknown organisation or failed settings read as the default template', async () => {
    mocks.bySlug.mockResolvedValue(null);
    expect(await readPublicPageLocaleFacts(bookingPage('nobody'))).toEqual({
      forceDutch: false,
      organizationDefault: null,
    });
    mocks.bySlug.mockResolvedValue(ORGANIZATION);
    mocks.settings.mockResolvedValue(null);
    expect(await readPublicPageLocaleFacts(bookingPage())).toEqual({
      forceDutch: false,
      organizationDefault: 'ar',
    });
  });
});

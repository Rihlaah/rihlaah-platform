// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { ORG_ID, segment, SITE_ID, siteRequest, siteTables } from './site-fixtures';

// Card #756: GET /config answers the key's site and organization with the
// analytics ids validated the way the booking page validates them.

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  findOrganizationProfile: vi.fn(),
  findOrganizationBookingSettings: vi.fn(),
  fetchOrgAnalyticsConfig: vi.fn(),
  fetchOrgFavicon: vi.fn(),
  fetchProcessorMethodSettings: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/repositories/sites/site-organization-repository', () => ({
  findOrganizationProfile: mocks.findOrganizationProfile,
}));
vi.mock('@/lib/repositories/sites/site-trip-repository', () => ({
  findOrganizationBookingSettings: mocks.findOrganizationBookingSettings,
}));
vi.mock('@/lib/analytics/fetch-org-analytics-config', () => ({
  fetchOrgAnalyticsConfig: mocks.fetchOrgAnalyticsConfig,
}));
vi.mock('@/lib/services/booking/fetch-org-favicon', () => ({
  fetchOrgFavicon: mocks.fetchOrgFavicon,
}));
vi.mock('@/lib/services/payments/fetch-processor-method-settings', () => ({
  fetchProcessorMethodSettings: mocks.fetchProcessorMethodSettings,
}));

const { GET } = await import('@/app/api/sites/v1/config/route');

beforeEach(() => {
  mocks.db = createFakeDb(siteTables());
  mocks.findOrganizationProfile.mockResolvedValue({
    company_name: 'Demo Travel',
    slug: 'demo-travel',
    default_locale: 'nl',
    email: 'info@demo.test',
    phone: '+31 20 000 0000',
    hajj_enabled: true,
  });
  mocks.findOrganizationBookingSettings.mockResolvedValue({
    branding_logo_url: 'https://img.test/logo.png',
    branding_button_color: '#112233',
  });
  mocks.fetchOrgAnalyticsConfig.mockResolvedValue({
    gaMeasurementId: 'G-ABC1234',
    gtmContainerId: 'GTM-BAD"<script>',
    metaPixelId: '1234567890',
  });
  mocks.fetchOrgFavicon.mockResolvedValue(null);
  mocks.fetchProcessorMethodSettings.mockResolvedValue({
    payment_processor: 'stripe',
    stripe_account_id: 'acct_1',
    stripe_charges_enabled: true,
  });
});

describe('GET /api/sites/v1/config', () => {
  it('answers the site and the organization of the key', async () => {
    const response = await GET(siteRequest('/config'), segment({}));

    expect(response.status).toBe(200);
    expect(mocks.findOrganizationProfile).toHaveBeenCalledWith(ORG_ID);
    expect(await response.json()).toEqual({
      site: { id: SITE_ID, name: 'DemoTravel', integration_mode: 'api' },
      organization: {
        name: 'Demo Travel',
        slug: 'demo-travel',
        default_locale: 'nl',
        email: 'info@demo.test',
        phone: '+31 20 000 0000',
        hajj_enabled: true,
      },
      branding: {
        logo_url: 'https://img.test/logo.png',
        header_image_url: null,
        favicon_url: null,
        background_color: '#f3f4f6',
        header_background_color: '#000000',
        secondary_color: '#1a1a1a',
        text_color: '#000000',
        button_color: '#112233',
      },
      analytics: {
        ga4_measurement_id: 'G-ABC1234',
        gtm_container_id: null,
        meta_pixel_id: '1234567890',
      },
      payment: { processor: 'stripe', online_ready: true },
      complete_profile: { url: null },
    });
  });

  it('answers the page our mails link to for the details of the travellers', async () => {
    const url = 'https://test.demotravel.nl/gegevens';
    mocks.db = createFakeDb(siteTables({ site: { complete_profile_url: url } }));

    const response = await GET(siteRequest('/config'), segment({}));

    expect((await response.json()).complete_profile).toEqual({ url });
  });

  it('reports a processor that cannot take payments as not ready', async () => {
    mocks.fetchProcessorMethodSettings.mockResolvedValue({
      payment_processor: 'stripe',
      stripe_account_id: null,
    });

    const body = await (await GET(siteRequest('/config'), segment({}))).json();

    expect(body.payment).toEqual({ processor: 'stripe', online_ready: false });
  });
});

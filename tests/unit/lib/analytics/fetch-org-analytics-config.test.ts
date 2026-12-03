import { beforeEach, describe, expect, it, vi } from 'vitest';

type QueryResult = {
  data: Record<string, string | null> | null;
  error: { message: string } | null;
};

let queryResult: QueryResult = { data: null, error: null };
const selectedColumns: string[] = [];

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: (columns: string) => {
        selectedColumns.push(columns);
        return { eq: () => ({ maybeSingle: async () => queryResult }) };
      },
    }),
  }),
}));

const { fetchOrgAnalyticsConfig } = await import('@/lib/analytics/fetch-org-analytics-config');
const { clearOrgPageSettingsCache } =
  await import('@/lib/services/booking/fetch-org-page-settings');

const ORG_ID = '00000000-0000-0000-0000-00000000000a';

beforeEach(() => {
  clearOrgPageSettingsCache();
  queryResult = { data: null, error: null };
  selectedColumns.length = 0;
});

describe('fetchOrgAnalyticsConfig', () => {
  it('returns the three ids from the shared page-settings read', async () => {
    queryResult = {
      data: {
        ga_measurement_id: 'G-ABC1234',
        gtm_container_id: 'GTM-ABC123',
        meta_pixel_id: '599569950607562',
      },
      error: null,
    };

    expect(await fetchOrgAnalyticsConfig(ORG_ID)).toEqual({
      gaMeasurementId: 'G-ABC1234',
      gtmContainerId: 'GTM-ABC123',
      metaPixelId: '599569950607562',
    });
    expect(selectedColumns).toEqual([
      'checkout_template, favicon_url, ga_measurement_id, gtm_container_id, meta_pixel_id',
    ]);
  });

  it('returns null for an id the organization has not configured', async () => {
    queryResult = { data: { ga_measurement_id: 'G-ABC1234', gtm_container_id: null }, error: null };

    expect(await fetchOrgAnalyticsConfig(ORG_ID)).toEqual({
      gaMeasurementId: 'G-ABC1234',
      gtmContainerId: null,
      metaPixelId: null,
    });
  });

  it('fails open to nulls when the read fails', async () => {
    queryResult = { data: null, error: { message: 'connection refused' } };

    expect(await fetchOrgAnalyticsConfig(ORG_ID)).toEqual({
      gaMeasurementId: null,
      gtmContainerId: null,
      metaPixelId: null,
    });
  });

  it('returns nulls when the organization has no settings row', async () => {
    expect(await fetchOrgAnalyticsConfig(ORG_ID)).toEqual({
      gaMeasurementId: null,
      gtmContainerId: null,
      metaPixelId: null,
    });
  });
});

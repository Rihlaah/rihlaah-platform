import { beforeEach, describe, expect, it, vi } from 'vitest';

type ColumnResult = {
  data: Record<string, string | null> | null;
  error: { message: string } | null;
};

let resultsByColumn: Record<string, ColumnResult> = {};
const selectedColumns: string[] = [];

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: (column: string) => {
        selectedColumns.push(column);
        return {
          eq: () => ({
            maybeSingle: async () => resultsByColumn[column] ?? { data: null, error: null },
          }),
        };
      },
    }),
  }),
}));

const { fetchOrgAnalyticsConfig } = await import('@/lib/analytics/fetch-org-analytics-config');

const ORG_ID = '00000000-0000-0000-0000-00000000000a';

beforeEach(() => {
  resultsByColumn = {};
  selectedColumns.length = 0;
});

describe('fetchOrgAnalyticsConfig', () => {
  it('returns both ids from two single-column queries', async () => {
    resultsByColumn = {
      ga_measurement_id: { data: { ga_measurement_id: 'G-ABC1234' }, error: null },
      gtm_container_id: { data: { gtm_container_id: 'GTM-ABC123' }, error: null },
      meta_pixel_id: { data: { meta_pixel_id: '599569950607562' }, error: null },
    };

    expect(await fetchOrgAnalyticsConfig(ORG_ID)).toEqual({
      gaMeasurementId: 'G-ABC1234',
      gtmContainerId: 'GTM-ABC123',
      metaPixelId: '599569950607562',
    });
    expect(selectedColumns.sort()).toEqual([
      'ga_measurement_id',
      'gtm_container_id',
      'meta_pixel_id',
    ]);
  });

  it('still returns the GA id when the gtm_container_id column does not exist yet', async () => {
    resultsByColumn = {
      ga_measurement_id: { data: { ga_measurement_id: 'G-ABC1234' }, error: null },
      gtm_container_id: { data: null, error: { message: 'column does not exist' } },
    };

    expect(await fetchOrgAnalyticsConfig(ORG_ID)).toEqual({
      gaMeasurementId: 'G-ABC1234',
      gtmContainerId: null,
      metaPixelId: null,
    });
  });

  it('still returns the GTM id when the ga_measurement_id query errors', async () => {
    resultsByColumn = {
      ga_measurement_id: { data: null, error: { message: 'column does not exist' } },
      gtm_container_id: { data: { gtm_container_id: 'GTM-ABC123' }, error: null },
    };

    expect(await fetchOrgAnalyticsConfig(ORG_ID)).toEqual({
      gaMeasurementId: null,
      gtmContainerId: 'GTM-ABC123',
      metaPixelId: null,
    });
  });

  it('fails open to a null pixel id when the meta_pixel_id column does not exist yet', async () => {
    resultsByColumn = {
      meta_pixel_id: { data: null, error: { message: 'column does not exist' } },
    };

    expect((await fetchOrgAnalyticsConfig(ORG_ID)).metaPixelId).toBeNull();
  });

  it('returns nulls when the organization has no settings row', async () => {
    expect(await fetchOrgAnalyticsConfig(ORG_ID)).toEqual({
      gaMeasurementId: null,
      gtmContainerId: null,
      metaPixelId: null,
    });
  });
});

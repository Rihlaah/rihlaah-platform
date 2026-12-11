import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type QueryResult = {
  data: Record<string, string | null> | null;
  error: { message: string } | null;
};

let queryResult: QueryResult;
let pendingReads: Array<(result: QueryResult) => void> = [];
let holdReads = false;
const selectedColumns: string[] = [];
const filteredOrganizationIds: string[] = [];
const fromMock = vi.fn((_table: string) => ({
  select: (columns: string) => {
    selectedColumns.push(columns);
    return {
      eq: (_column: string, organizationId: string) => {
        filteredOrganizationIds.push(organizationId);
        return { maybeSingle: () => answerRead() };
      },
    };
  },
}));

function answerRead(): Promise<QueryResult> {
  if (!holdReads) {
    return Promise.resolve(queryResult);
  }
  return new Promise((resolve) => pendingReads.push(resolve));
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

const {
  clearOrgPageSettingsCache,
  fetchOrgPageSettings,
  ORG_PAGE_SETTINGS_MAX_ENTRIES,
  ORG_PAGE_SETTINGS_TTL_MS,
} = await import('@/lib/services/booking/fetch-org-page-settings');

const ORG_ID = '00000000-0000-0000-0000-00000000000a';
const FULL_ROW = {
  checkout_template: 'celebrity-holidays-hajj',
  favicon_url: '/favicons/demo-travels.svg',
  ga_measurement_id: 'G-ABC1234',
  gtm_container_id: 'GTM-ABC123',
  meta_pixel_id: '599569950607562',
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T12:00:00.000Z'));
  clearOrgPageSettingsCache();
  queryResult = { data: FULL_ROW, error: null };
  holdReads = false;
  pendingReads = [];
  selectedColumns.length = 0;
  filteredOrganizationIds.length = 0;
  fromMock.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('fetchOrgPageSettings', () => {
  it('reads the five page-settings columns in one select on the org', async () => {
    expect(await fetchOrgPageSettings(ORG_ID)).toEqual({
      checkoutTemplate: 'celebrity-holidays-hajj',
      faviconUrl: '/favicons/demo-travels.svg',
      gaMeasurementId: 'G-ABC1234',
      gtmContainerId: 'GTM-ABC123',
      metaPixelId: '599569950607562',
    });
    expect(fromMock).toHaveBeenCalledExactlyOnceWith('organization_booking_settings');
    expect(selectedColumns).toEqual([
      'checkout_template, favicon_url, ga_measurement_id, gtm_container_id, meta_pixel_id',
    ]);
    expect(filteredOrganizationIds).toEqual([ORG_ID]);
  });

  it('answers all-null settings when the org has no settings row', async () => {
    queryResult = { data: null, error: null };

    expect(await fetchOrgPageSettings(ORG_ID)).toEqual({
      checkoutTemplate: null,
      faviconUrl: null,
      gaMeasurementId: null,
      gtmContainerId: null,
      metaPixelId: null,
    });
  });

  it('answers null when the read fails', async () => {
    queryResult = { data: null, error: { message: 'connection refused' } };

    expect(await fetchOrgPageSettings(ORG_ID)).toBeNull();
  });
});

describe('fetchOrgPageSettings cache', () => {
  it('serves a second call within 60 s without a read', async () => {
    await fetchOrgPageSettings(ORG_ID);
    vi.advanceTimersByTime(ORG_PAGE_SETTINGS_TTL_MS - 1);

    await fetchOrgPageSettings(ORG_ID);

    expect(fromMock).toHaveBeenCalledTimes(1);
  });

  it('reads again once 60 s have passed and returns the new value', async () => {
    await fetchOrgPageSettings(ORG_ID);
    queryResult = { data: { ...FULL_ROW, favicon_url: '/favicons/new.svg' }, error: null };
    vi.advanceTimersByTime(ORG_PAGE_SETTINGS_TTL_MS);

    const settings = await fetchOrgPageSettings(ORG_ID);

    expect(settings?.faviconUrl).toBe('/favicons/new.svg');
    expect(fromMock).toHaveBeenCalledTimes(2);
  });

  it('waits for the fresh read after 60 s instead of serving the old value', async () => {
    await fetchOrgPageSettings(ORG_ID);
    vi.advanceTimersByTime(ORG_PAGE_SETTINGS_TTL_MS);
    holdReads = true;

    let settled = false;
    const next = fetchOrgPageSettings(ORG_ID).then((settings) => {
      settled = true;
      return settings;
    });
    await Promise.resolve();
    expect(settled).toBe(false);

    pendingReads[0]({ data: { ...FULL_ROW, checkout_template: 'basic' }, error: null });
    expect((await next)?.checkoutTemplate).toBe('basic');
  });

  it('never caches a failed read', async () => {
    queryResult = { data: null, error: { message: 'timeout' } };
    expect(await fetchOrgPageSettings(ORG_ID)).toBeNull();

    queryResult = { data: FULL_ROW, error: null };
    expect((await fetchOrgPageSettings(ORG_ID))?.faviconUrl).toBe('/favicons/demo-travels.svg');
    expect(fromMock).toHaveBeenCalledTimes(2);
  });

  it('never caches a read that threw, and passes the error on', async () => {
    fromMock.mockImplementationOnce(() => {
      throw new Error('fetch failed');
    });
    await expect(fetchOrgPageSettings(ORG_ID)).rejects.toThrow('fetch failed');

    expect((await fetchOrgPageSettings(ORG_ID))?.faviconUrl).toBe('/favicons/demo-travels.svg');
  });

  it('shares one in-flight read between concurrent callers', async () => {
    holdReads = true;
    const first = fetchOrgPageSettings(ORG_ID);
    const second = fetchOrgPageSettings(ORG_ID);

    pendingReads[0]({ data: FULL_ROW, error: null });

    expect(await first).toBe(await second);
    expect(fromMock).toHaveBeenCalledTimes(1);
  });

  it('keys the cache by organization id', async () => {
    await fetchOrgPageSettings('org-a');
    await fetchOrgPageSettings('org-b');

    expect(filteredOrganizationIds).toEqual(['org-a', 'org-b']);
  });

  it('keeps at most 500 entries and drops the oldest first', async () => {
    for (let index = 0; index <= ORG_PAGE_SETTINGS_MAX_ENTRIES; index += 1) {
      await fetchOrgPageSettings(`org-${index}`);
    }
    fromMock.mockClear();

    await fetchOrgPageSettings(`org-${ORG_PAGE_SETTINGS_MAX_ENTRIES}`);
    await fetchOrgPageSettings('org-1');
    expect(fromMock).toHaveBeenCalledTimes(0);

    await fetchOrgPageSettings('org-0');
    expect(fromMock).toHaveBeenCalledTimes(1);
  });
});

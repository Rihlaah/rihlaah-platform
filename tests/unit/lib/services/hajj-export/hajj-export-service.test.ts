import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HajjListRpcRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';

// Card #683: the export reads the registrations of one season page by page (the RPC gives at most
// 200 rows per call) and refuses to write a partial file above the ceiling.

const mocks = vi.hoisted(() => ({
  openHajjSeasonReader: vi.fn(),
  listHajjRegistrationRows: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/hajj-dashboard/hajj-dashboard-service', () => ({
  openHajjSeasonReader: mocks.openHajjSeasonReader,
}));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  listHajjRegistrationRows: mocks.listHajjRegistrationRows,
}));

const { exportHajjRegistrations, HajjExportTooLargeError, HAJJ_EXPORT_MAX_ROWS } =
  await import('@/lib/services/hajj-export/hajj-export-service');

const PAGE_SIZE = 200;
const SMALL_SEASON = 3;
const LAST_PAGE_ROWS = 5;
const EXTRA_ROWS = 10;
const CLIENT = { name: 'user-client' };
const CALLER = { authHeader: 'Bearer token', organizationId: 'org-1', seasonSlug: 'hadj-mei-2027' };
const NOW = new Date('2026-12-10T22:30:00Z');

function rows(count: number, total: number): HajjListRpcRow[] {
  return Array.from({ length: count }, (_, index) => ({
    registration_id: `id-${index}`,
    registration_number: `HAJ-${index}`,
    status: 'new',
    created_at: '2026-12-01T10:30:00Z',
    contact_first_name: 'A',
    contact_last_name: 'B',
    contact_email: 'a@example.com',
    contact_phone: '06',
    companion_count: 0,
    main_person_id: null,
    main_first_name: null,
    main_last_name: null,
    main_gender: null,
    main_passport_number: null,
    has_passport_copy: false,
    has_photo: false,
    total_count: total,
    status_reason: null,
    package_name: null,
    package_check_requested_at: null,
    package_reminder_count: 0,
    package_reported_at: null,
    reported_person_count: null,
    details_requested_at: null,
    details_reminder_count: 0,
    details_submitted_at: null,
    details_state: null,
    person_count_mismatch: null,
    changed_by_customer: false,
    missing: [],
  }));
}

function dataLines(csv: string): number {
  return csv.split('\r\n').length - 2;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.openHajjSeasonReader.mockResolvedValue({
    client: CLIENT,
    season: { id: 'season-1', slug: 'hadj-mei-2027' },
  });
});

describe('exportHajjRegistrations', () => {
  it('exports the chosen status only', async () => {
    mocks.listHajjRegistrationRows.mockResolvedValueOnce(rows(1, 1));

    await exportHajjRegistrations({ ...CALLER, search: '', status: 'no_package', now: NOW });

    expect(mocks.listHajjRegistrationRows).toHaveBeenCalledWith(
      CLIENT,
      expect.objectContaining({ status: 'no_package' }),
    );
  });

  it('reads one page for a small season and names the file after season and Amsterdam date', async () => {
    mocks.listHajjRegistrationRows.mockResolvedValueOnce(rows(SMALL_SEASON, SMALL_SEASON));

    const result = await exportHajjRegistrations({ ...CALLER, search: '', now: NOW });

    expect(mocks.listHajjRegistrationRows).toHaveBeenCalledTimes(1);
    expect(mocks.listHajjRegistrationRows).toHaveBeenCalledWith(CLIENT, {
      seasonId: 'season-1',
      search: '',
      limit: PAGE_SIZE,
      offset: 0,
      status: null,
      packageReported: null,
      detailsState: null,
    });
    expect(dataLines(result.csv)).toBe(SMALL_SEASON);
    expect(result.filename).toBe('hadj-aanmeldingen-hadj-mei-2027-2026-12-10.csv');
  });

  it('dates the file in the time of Amsterdam', async () => {
    mocks.listHajjRegistrationRows.mockResolvedValueOnce([]);

    const result = await exportHajjRegistrations({
      ...CALLER,
      search: '',
      now: new Date('2026-12-10T23:30:00Z'),
    });

    expect(result.filename).toBe('hadj-aanmeldingen-hadj-mei-2027-2026-12-11.csv');
  });

  it('passes the active search term to every page', async () => {
    mocks.listHajjRegistrationRows.mockResolvedValueOnce(rows(1, 1));

    await exportHajjRegistrations({ ...CALLER, search: '  jansen ', now: NOW });

    expect(mocks.listHajjRegistrationRows.mock.calls[0][1].search).toBe('jansen');
  });

  it('pages until total_count rows are read', async () => {
    const total = PAGE_SIZE * 2 + LAST_PAGE_ROWS;
    mocks.listHajjRegistrationRows
      .mockResolvedValueOnce(rows(PAGE_SIZE, total))
      .mockResolvedValueOnce(rows(PAGE_SIZE, total))
      .mockResolvedValueOnce(rows(LAST_PAGE_ROWS, total));

    const result = await exportHajjRegistrations({ ...CALLER, search: '', now: NOW });

    const offsets = mocks.listHajjRegistrationRows.mock.calls.map((call) => call[1].offset);
    expect(offsets).toEqual([0, PAGE_SIZE, PAGE_SIZE * 2]);
    expect(dataLines(result.csv)).toBe(total);
  });

  it('stops when a page comes back empty, so a shrinking season cannot loop forever', async () => {
    mocks.listHajjRegistrationRows
      .mockResolvedValueOnce(rows(PAGE_SIZE, PAGE_SIZE + EXTRA_ROWS))
      .mockResolvedValueOnce([]);

    const result = await exportHajjRegistrations({ ...CALLER, search: '', now: NOW });

    expect(dataLines(result.csv)).toBe(PAGE_SIZE);
  });

  it('refuses above the ceiling, before reading more pages', async () => {
    mocks.listHajjRegistrationRows.mockResolvedValueOnce(rows(PAGE_SIZE, HAJJ_EXPORT_MAX_ROWS + 1));

    await expect(
      exportHajjRegistrations({ ...CALLER, search: '', now: NOW }),
    ).rejects.toBeInstanceOf(HajjExportTooLargeError);
    expect(mocks.listHajjRegistrationRows).toHaveBeenCalledTimes(1);
  });

  it('exports exactly the ceiling', async () => {
    const pages = HAJJ_EXPORT_MAX_ROWS / PAGE_SIZE;
    for (let page = 0; page < pages; page += 1) {
      mocks.listHajjRegistrationRows.mockResolvedValueOnce(rows(PAGE_SIZE, HAJJ_EXPORT_MAX_ROWS));
    }

    const result = await exportHajjRegistrations({ ...CALLER, search: '', now: NOW });

    expect(dataLines(result.csv)).toBe(HAJJ_EXPORT_MAX_ROWS);
  });

  it('lets the season / organisation checks fail the export', async () => {
    mocks.openHajjSeasonReader.mockRejectedValue(new Error('not found'));

    await expect(exportHajjRegistrations({ ...CALLER, search: '', now: NOW })).rejects.toThrow(
      'not found',
    );
    expect(mocks.listHajjRegistrationRows).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadPublicPackagesOverview } from '@/lib/services/hajj-overview/public-overview';

import { packageRow } from '../../../../stubs/hajj-overview';

import type { HajjSeasonRow } from '@/lib/repositories/hajj-season-repository';

// The overview of the public page and the site API: read on its own, and "no packages" when that
// read fails (a platform can run before its backend has the migration).

const mocks = vi.hoisted(() => ({ list: vi.fn() }));

vi.mock('@/lib/repositories/hajj-package-overview-repository', () => ({
  listPublicOverviewRows: mocks.list,
}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => 'service-role-client' }));

function season(features: unknown): HajjSeasonRow {
  return { id: 'season-1', organization_id: 'org-1', features } as HajjSeasonRow;
}

beforeEach(() => {
  vi.restoreAllMocks();
  mocks.list.mockReset();
});

describe('loadPublicPackagesOverview', () => {
  it('reads nothing while the switch of the season is off', async () => {
    expect(await loadPublicPackagesOverview(season({}))).toBeNull();
    expect(await loadPublicPackagesOverview(season(undefined))).toBeNull();
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it('reads the packages of the season with the service role', async () => {
    mocks.list.mockResolvedValue([packageRow()]);

    const overview = await loadPublicPackagesOverview(season({ packages: true }));

    expect(overview?.items[0].name).toBe('Pakket 201');
    expect(mocks.list).toHaveBeenCalledWith('service-role-client', {
      organizationId: 'org-1',
      seasonId: 'season-1',
    });
  });

  it('shows no packages, and says so in the log, when the read fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.list.mockRejectedValue(new Error('column hajj_packages.start_date does not exist'));

    expect(await loadPublicPackagesOverview(season({ packages: true }))).toBeNull();
    expect(log).toHaveBeenCalledWith('[hajj] packages overview read failed', expect.any(Error));
  });

  it('shows no packages when none has a hotel or a flight', async () => {
    mocks.list.mockResolvedValue([
      packageRow({ hajj_package_stays: [], hajj_package_flights: [] }),
    ]);

    expect(await loadPublicPackagesOverview(season({ packages: true }))).toBeNull();
  });
});

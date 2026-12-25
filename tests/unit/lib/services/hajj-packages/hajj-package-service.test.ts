import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

// Card #765: the package service runs as the signed-in user. The organisation comes from the
// session, the season must be one of that organisation, and what the database refuses (RLS, a
// package in use, a trip that is no Hajj trip) becomes its own error.

const ORG_ID = 'org-1';
const SEASON_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const PACKAGE_ID = '1a2b3c4d-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const TRIP_ID = '9f8e7d6c-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const USER_CLIENT = { marker: 'user-client' };
const CALLER = { authHeader: 'Bearer access-token', organizationId: ORG_ID };
const SEASON_REQUEST = { ...CALLER, seasonId: SEASON_ID };
const PACKAGE_REQUEST = { ...SEASON_REQUEST, packageId: PACKAGE_ID };
const SCOPE = { organizationId: ORG_ID, seasonId: SEASON_ID };
const TARGET = { ...SCOPE, packageId: PACKAGE_ID };
const translate = (key: string) => key;

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  findSeasonRow: vi.fn(),
  listPackageRows: vi.fn(),
  findPackageRow: vi.fn(),
  insertPackageRow: vi.fn(),
  updatePackageRow: vi.fn(),
  deletePackageRow: vi.fn(),
  listHajjTripRows: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
}));
vi.mock('@/lib/repositories/hajj-season-admin-repository', () => ({
  findSeasonRow: mocks.findSeasonRow,
}));
vi.mock('@/lib/repositories/hajj-package-repository', () => ({
  listPackageRows: mocks.listPackageRows,
  findPackageRow: mocks.findPackageRow,
  insertPackageRow: mocks.insertPackageRow,
  updatePackageRow: mocks.updatePackageRow,
  deletePackageRow: mocks.deletePackageRow,
  listHajjTripRows: mocks.listHajjTripRows,
}));

const { createHajjPackage, deleteHajjPackage, listHajjPackages, updateHajjPackage } =
  await import('@/lib/services/hajj-packages/hajj-package-service');
const {
  HajjPackageInUseError,
  HajjPackagePermissionError,
  HajjPackageRepositoryError,
  HajjPackageTripError,
} = await import('@/lib/services/hajj-packages/hajj-package-errors');

const FORM = {
  name: 'Comfort',
  nusukPackageName: '',
  category: 'Mina B',
  roomTypes: ['2-persoons'],
  tripId: TRIP_ID,
  sortOrder: '1',
};

const PAYLOAD = {
  name: 'Comfort',
  nusuk_package_name: null,
  category: 'Mina B',
  room_types: ['2-persoons'],
  trip_id: TRIP_ID,
  sort_order: 1,
};

const TRIP_ROW = {
  id: TRIP_ID,
  trip_name: 'Hadj A',
  start_date: '2027-05-10',
  end_date: '2027-05-30',
};

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: PACKAGE_ID,
    name: 'Comfort',
    nusuk_package_name: null,
    category: 'Mina B',
    room_types: ['2-persoons'],
    trip_id: TRIP_ID,
    sort_order: 1,
    is_active: true,
    trips: TRIP_ROW,
    hajj_registrations: [{ count: 3 }],
    ...overrides,
  };
}

const PACKAGE = {
  id: PACKAGE_ID,
  name: 'Comfort',
  nusukPackageName: null,
  category: 'Mina B',
  roomTypes: ['2-persoons'],
  tripId: TRIP_ID,
  trip: { id: TRIP_ID, name: 'Hadj A', startDate: '2027-05-10', endDate: '2027-05-30' },
  sortOrder: 1,
  isActive: true,
  registrationCount: 3,
};

function refusal(code: string, message = 'refused') {
  return new HajjPackageRepositoryError(code, message);
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ organizationId: ORG_ID });
  mocks.createBearerUserClient.mockReturnValue(USER_CLIENT);
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.findSeasonRow.mockResolvedValue({ id: SEASON_ID });
  mocks.findPackageRow.mockResolvedValue(row());
  mocks.listPackageRows.mockResolvedValue([row()]);
  mocks.listHajjTripRows.mockResolvedValue([TRIP_ROW]);
  mocks.insertPackageRow.mockResolvedValue(row());
  mocks.updatePackageRow.mockResolvedValue(row());
  mocks.deletePackageRow.mockResolvedValue(true);
});

describe('listHajjPackages', () => {
  it('returns the packages with their count and trip, and the Hajj trips', async () => {
    const result = await listHajjPackages(SEASON_REQUEST);

    expect(mocks.createBearerUserClient).toHaveBeenCalledWith('access-token');
    expect(mocks.listPackageRows).toHaveBeenCalledWith(USER_CLIENT, SCOPE);
    expect(mocks.listHajjTripRows).toHaveBeenCalledWith(USER_CLIENT, ORG_ID);
    expect(result.packages).toEqual([PACKAGE]);
    expect(result.trips).toEqual([PACKAGE.trip]);
  });

  it('gives a package without a trip and without registrations', async () => {
    mocks.listPackageRows.mockResolvedValue([
      row({ trip_id: null, trips: null, hajj_registrations: [] }),
    ]);

    const [found] = (await listHajjPackages(SEASON_REQUEST)).packages;

    expect(found).toMatchObject({ tripId: null, trip: null, registrationCount: 0 });
  });

  it('answers not found without the module, for another organisation and a malformed id', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValueOnce(false);
    await expect(listHajjPackages(SEASON_REQUEST)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    mocks.findSeasonRow.mockResolvedValueOnce(null);
    await expect(listHajjPackages(SEASON_REQUEST)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    await expect(listHajjPackages({ ...CALLER, seasonId: 'abc' })).rejects.toBeInstanceOf(
      OrganizerNotFoundError,
    );
    expect(mocks.listPackageRows).not.toHaveBeenCalled();
  });
});

describe('createHajjPackage', () => {
  it('writes the package in the season of the session', async () => {
    const created = await createHajjPackage({ ...SEASON_REQUEST, input: FORM, translate });

    expect(mocks.insertPackageRow).toHaveBeenCalledWith(USER_CLIENT, SCOPE, PAYLOAD);
    expect(created).toEqual(PACKAGE);
  });

  it('refuses a wrong input before writing', async () => {
    await expect(
      createHajjPackage({ ...SEASON_REQUEST, input: { ...FORM, roomTypes: [] }, translate }),
    ).rejects.toThrow('roomTypes');
    expect(mocks.insertPackageRow).not.toHaveBeenCalled();
  });

  it.each([
    ['a refusal by RLS', refusal('42501'), HajjPackagePermissionError],
    ['a trip that is no Hajj trip', refusal('P0001', 'PACKAGE_TRIP_INVALID'), HajjPackageTripError],
  ])('turns %s into its own error', async (_, failure, expected) => {
    mocks.insertPackageRow.mockRejectedValue(failure);

    await expect(
      createHajjPackage({ ...SEASON_REQUEST, input: FORM, translate }),
    ).rejects.toBeInstanceOf(expected);
  });

  it('passes any other database error on', async () => {
    const failure = refusal('XX000');
    mocks.insertPackageRow.mockRejectedValue(failure);

    await expect(createHajjPackage({ ...SEASON_REQUEST, input: FORM, translate })).rejects.toBe(
      failure,
    );
  });
});

describe('updateHajjPackage', () => {
  it('writes the whole form to the package of this season', async () => {
    await updateHajjPackage({ ...PACKAGE_REQUEST, input: FORM, translate });

    expect(mocks.updatePackageRow).toHaveBeenCalledWith(USER_CLIENT, TARGET, PAYLOAD);
  });

  it('writes only the active switch when that is all that is sent', async () => {
    await updateHajjPackage({ ...PACKAGE_REQUEST, input: { isActive: false }, translate });

    expect(mocks.updatePackageRow).toHaveBeenCalledWith(USER_CLIENT, TARGET, { is_active: false });
  });

  it('answers not found for a package of another season or a malformed id', async () => {
    mocks.findPackageRow.mockResolvedValueOnce(null);
    await expect(
      updateHajjPackage({ ...PACKAGE_REQUEST, input: FORM, translate }),
    ).rejects.toBeInstanceOf(OrganizerNotFoundError);
    await expect(
      updateHajjPackage({ ...SEASON_REQUEST, packageId: 'abc', input: FORM, translate }),
    ).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(mocks.updatePackageRow).not.toHaveBeenCalled();
  });

  it('is a refusal when no row changes: an admin may only read', async () => {
    mocks.updatePackageRow.mockResolvedValue(null);

    await expect(
      updateHajjPackage({ ...PACKAGE_REQUEST, input: FORM, translate }),
    ).rejects.toBeInstanceOf(HajjPackagePermissionError);
  });
});

describe('deleteHajjPackage', () => {
  it('deletes the package of this season', async () => {
    await deleteHajjPackage(PACKAGE_REQUEST);

    expect(mocks.deletePackageRow).toHaveBeenCalledWith(USER_CLIENT, TARGET);
  });

  it('says a package with registrations is in use', async () => {
    mocks.deletePackageRow.mockRejectedValue(refusal('23503', 'hajj_registrations_package_fkey'));

    await expect(deleteHajjPackage(PACKAGE_REQUEST)).rejects.toBeInstanceOf(HajjPackageInUseError);
  });

  it('is a refusal when no row is deleted', async () => {
    mocks.deletePackageRow.mockResolvedValue(false);

    await expect(deleteHajjPackage(PACKAGE_REQUEST)).rejects.toBeInstanceOf(
      HajjPackagePermissionError,
    );
  });

  it('answers not found for an unknown package', async () => {
    mocks.findPackageRow.mockResolvedValue(null);

    await expect(deleteHajjPackage(PACKAGE_REQUEST)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(mocks.deletePackageRow).not.toHaveBeenCalled();
  });
});

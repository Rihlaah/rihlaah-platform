import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OrganizerAuthError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

// Card #683: the dashboard service authenticates the organiser, reads as that user, always names the
// organisation, and answers "not found" for everything the caller may not see.

const ORG_ID = 'org-1';
const USER_CLIENT = { marker: 'user-client' };
const LATEST_COUNT = 12;
const OLDER_COUNT = 3;
const TOTAL_MATCHES = 51;
const PAGE_SIZE = 50;
const REGISTRATION_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchOrganizationHasHajjTrips: vi.fn(),
  fetchHajjSeasonRows: vi.fn(),
  listHajjRegistrationRows: vi.fn(),
  countHajjRegistrationViews: vi.fn(),
  fetchListedRegistration: vi.fn(),
  fetchHajjRegistrationRow: vi.fn(),
  markHajjRegistrationSeen: vi.fn(),
  fetchRegistrationPotentialComments: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/repositories/hajj-dashboard-action-repository', () => ({
  markHajjRegistrationSeen: mocks.markHajjRegistrationSeen,
}));
vi.mock('@/lib/repositories/hajj-potential-repository', () => ({
  fetchRegistrationPotentialComments: mocks.fetchRegistrationPotentialComments,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
  fetchOrganizationHasHajjTrips: mocks.fetchOrganizationHasHajjTrips,
  fetchHajjSeasonRows: mocks.fetchHajjSeasonRows,
  listHajjRegistrationRows: mocks.listHajjRegistrationRows,
  countHajjRegistrationViews: mocks.countHajjRegistrationViews,
  fetchListedRegistration: mocks.fetchListedRegistration,
  fetchHajjRegistrationRow: mocks.fetchHajjRegistrationRow,
}));

const {
  getHajjModuleStatus,
  getHajjRegistrationDetail,
  listHajjDashboardRegistrations,
  openHajjSeasonReader,
  openHajjSeasonsReader,
} = await import('@/lib/services/hajj-dashboard/hajj-dashboard-service');

const AUTH_HEADER = 'Bearer access-token';

function seasonRow(id: string, slug: string, start: string, count: number) {
  return {
    id,
    label: 'Hadj',
    slug,
    hijri_year: 1448,
    status: 'published',
    expected_start_date: start,
    expected_end_date: null,
    hajj_registrations: [{ count }],
  };
}

const LATEST = seasonRow('season-2', 'hadj-mei-2027', '2027-05-10', LATEST_COUNT);
const OLDER = seasonRow('season-1', 'hadj-juni-2026', '2026-06-10', OLDER_COUNT);

function rpcRow(id: string, total: number) {
  return {
    registration_id: id,
    registration_number: `HAJ-${id}`,
    status: 'new',
    created_at: '2026-12-01T10:00:00Z',
    contact_first_name: 'Contact',
    contact_last_name: 'Persoon',
    contact_email: 'c@example.com',
    contact_phone: '061',
    companion_count: 1,
    main_person_id: null,
    main_first_name: null,
    main_last_name: null,
    main_gender: null,
    main_passport_number: null,
    has_passport_copy: false,
    has_photo: true,
    total_count: String(total),
  };
}

function registrationRow(seasonId: string) {
  return {
    id: REGISTRATION_ID,
    registration_number: 'HAJ-2027-05-0001',
    status: 'new',
    source: 'public_form',
    created_at: '2026-12-01T10:00:00Z',
    consent_at: null,
    companion_count: 0,
    contact_first_name: 'Contact',
    contact_last_name: 'Persoon',
    contact_email: 'c@example.com',
    contact_phone: '061',
    season: { id: seasonId, label: 'Hadj', slug: 'x', hijri_year: 1448 },
    persons: [],
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ organizationId: ORG_ID });
  mocks.createBearerUserClient.mockReturnValue(USER_CLIENT);
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.fetchOrganizationHasHajjTrips.mockResolvedValue(false);
  mocks.fetchHajjSeasonRows.mockResolvedValue([LATEST, OLDER]);
  mocks.listHajjRegistrationRows.mockResolvedValue([]);
  mocks.countHajjRegistrationViews.mockResolvedValue([
    { view: 'active', registrations: 2, travellers: 5 },
  ]);
});

describe('getHajjModuleStatus', () => {
  it('reads the flag of the authenticated organisation as the signed-in user', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    const status = await getHajjModuleStatus({ authHeader: AUTH_HEADER, organizationId: ORG_ID });

    expect(status).toEqual({ enabled: false, hasTrips: false });
    expect(mocks.createBearerUserClient).toHaveBeenCalledWith('access-token');
    expect(mocks.fetchOrganizationHajjEnabled).toHaveBeenCalledWith(USER_CLIENT, ORG_ID);
  });

  // Card #766: with the module off, existing Hajj trips stay reachable.
  it('tells that an organisation with the module off still has Hajj trips', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);
    mocks.fetchOrganizationHasHajjTrips.mockResolvedValue(true);

    const status = await getHajjModuleStatus({ authHeader: AUTH_HEADER, organizationId: ORG_ID });

    expect(status).toEqual({ enabled: false, hasTrips: true });
    expect(mocks.fetchOrganizationHasHajjTrips).toHaveBeenCalledWith(USER_CLIENT, ORG_ID);
  });

  it('does not look for Hajj trips with the module on', async () => {
    const status = await getHajjModuleStatus({ authHeader: AUTH_HEADER, organizationId: ORG_ID });

    expect(status).toEqual({ enabled: true });
    expect(mocks.fetchOrganizationHasHajjTrips).not.toHaveBeenCalled();
  });

  it('lets an authentication failure through', async () => {
    mocks.authenticateOrganizer.mockRejectedValue(new OrganizerAuthError('no token'));

    await expect(getHajjModuleStatus({ authHeader: null })).rejects.toBeInstanceOf(
      OrganizerAuthError,
    );
  });
});

describe('listHajjDashboardRegistrations', () => {
  const base = { authHeader: AUTH_HEADER, organizationId: ORG_ID, search: '', page: 1 };

  it('answers not found and reads nothing when the module is off', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    await expect(listHajjDashboardRegistrations(base)).rejects.toBeInstanceOf(
      OrganizerNotFoundError,
    );
    expect(mocks.fetchHajjSeasonRows).not.toHaveBeenCalled();
    expect(mocks.listHajjRegistrationRows).not.toHaveBeenCalled();
  });

  it('shows the latest season by default and names the organisation in the season read', async () => {
    mocks.listHajjRegistrationRows.mockResolvedValue([
      rpcRow('a', TOTAL_MATCHES),
      rpcRow('b', TOTAL_MATCHES),
    ]);

    const result = await listHajjDashboardRegistrations(base);

    expect(mocks.fetchHajjSeasonRows).toHaveBeenCalledWith(USER_CLIENT, ORG_ID);
    expect(result.season?.slug).toBe('hadj-mei-2027');
    expect(result.seasons.map((season) => season.slug)).toEqual([
      'hadj-mei-2027',
      'hadj-juni-2026',
    ]);
    expect(result.total).toBe(TOTAL_MATCHES);
    expect(result.rows.map((row) => row.id)).toEqual(['a', 'b']);
    expect(result.pageSize).toBe(PAGE_SIZE);
  });

  it('lists the season named in the URL and pages by 50', async () => {
    await listHajjDashboardRegistrations({
      ...base,
      seasonSlug: 'hadj-juni-2026',
      search: ' aisha ',
      page: 3,
    });

    expect(mocks.listHajjRegistrationRows).toHaveBeenCalledWith(USER_CLIENT, {
      seasonId: 'season-1',
      search: 'aisha',
      limit: 50,
      offset: 100,
      view: 'active',
    });
    expect(mocks.countHajjRegistrationViews).toHaveBeenCalledWith(USER_CLIENT, {
      seasonId: 'season-1',
      search: 'aisha',
    });
  });

  it('shows the chosen tab with the counts of every tab', async () => {
    const result = await listHajjDashboardRegistrations({ ...base, view: 'no_package' });

    expect(mocks.listHajjRegistrationRows).toHaveBeenCalledWith(
      USER_CLIENT,
      expect.objectContaining({ view: 'no_package' }),
    );
    expect(result.counts).toEqual({ active: { registrations: 2, travellers: 5 } });
  });

  it('answers not found for a season that is not one of the organisation', async () => {
    await expect(
      listHajjDashboardRegistrations({ ...base, seasonSlug: 'other-org-season' }),
    ).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(mocks.listHajjRegistrationRows).not.toHaveBeenCalled();
  });

  it('returns an empty result without reading registrations when there is no season', async () => {
    mocks.fetchHajjSeasonRows.mockResolvedValue([]);

    const result = await listHajjDashboardRegistrations(base);

    expect(result).toMatchObject({ seasons: [], season: null, rows: [], total: 0 });
    expect(mocks.listHajjRegistrationRows).not.toHaveBeenCalled();
  });

  it('counts a missing total as zero and treats a bad page as page 1', async () => {
    const result = await listHajjDashboardRegistrations({ ...base, page: Number.NaN });

    expect(result.total).toBe(0);
    expect(result.page).toBe(1);
  });
});

describe('getHajjRegistrationDetail', () => {
  const input = {
    authHeader: AUTH_HEADER,
    organizationId: ORG_ID,
    registrationId: REGISTRATION_ID,
  };

  it('maps a registration of one of the organisation seasons', async () => {
    mocks.fetchHajjRegistrationRow.mockResolvedValue(registrationRow('season-2'));
    mocks.fetchListedRegistration.mockResolvedValue({ details_state: 'requested', missing: [] });

    const detail = await getHajjRegistrationDetail(input);

    expect(detail.registrationNumber).toBe('HAJ-2027-05-0001');
    expect(detail.season.name).toBe('Hadj mei 2027');
    expect(detail.detailsState).toBe('requested');
    expect(mocks.fetchListedRegistration).toHaveBeenCalledWith(
      USER_CLIENT,
      'season-2',
      REGISTRATION_ID,
    );
  });

  it('adds the comments of the potential it came from (card #860)', async () => {
    mocks.fetchHajjRegistrationRow.mockResolvedValue(registrationRow('season-2'));
    mocks.fetchRegistrationPotentialComments.mockResolvedValue([
      { id: 'c1', author_name: 'Sara', body: 'Gebeld', created_at: '2026-12-01T10:00:00Z' },
    ]);

    const detail = await getHajjRegistrationDetail(input);

    expect(detail.potentialComments).toEqual([
      { id: 'c1', authorName: 'Sara', body: 'Gebeld', createdAt: '2026-12-01T10:00:00Z' },
    ]);
    expect(mocks.fetchRegistrationPotentialComments).toHaveBeenCalledWith(
      USER_CLIENT,
      ORG_ID,
      REGISTRATION_ID,
    );
  });

  it('still shows the registration when those comments cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.fetchHajjRegistrationRow.mockResolvedValue(registrationRow('season-2'));
    mocks.fetchRegistrationPotentialComments.mockRejectedValue(new Error('down'));

    expect((await getHajjRegistrationDetail(input)).potentialComments).toEqual([]);
  });

  it('marks the registration as seen for the organisation after reading it', async () => {
    mocks.fetchHajjRegistrationRow.mockResolvedValue(registrationRow('season-2'));

    await getHajjRegistrationDetail(input);

    expect(mocks.markHajjRegistrationSeen).toHaveBeenCalledWith({
      registrationId: REGISTRATION_ID,
      organizationId: ORG_ID,
    });
    expect(mocks.fetchHajjRegistrationRow.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.markHajjRegistrationSeen.mock.invocationCallOrder[0],
    );
  });

  it('still shows the registration when marking it as seen fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.fetchHajjRegistrationRow.mockResolvedValue(registrationRow('season-2'));
    mocks.markHajjRegistrationSeen.mockRejectedValue(new Error('down'));

    await expect(getHajjRegistrationDetail(input)).resolves.toMatchObject({
      registrationNumber: 'HAJ-2027-05-0001',
    });
  });

  it('answers not found for a registration of another organisation', async () => {
    mocks.fetchHajjRegistrationRow.mockResolvedValue(registrationRow('season-of-other-org'));

    await expect(getHajjRegistrationDetail(input)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(mocks.markHajjRegistrationSeen).not.toHaveBeenCalled();
  });

  it('answers not found for an unknown registration', async () => {
    mocks.fetchHajjRegistrationRow.mockResolvedValue(null);

    await expect(getHajjRegistrationDetail(input)).rejects.toBeInstanceOf(OrganizerNotFoundError);
  });

  it('answers not found for an id that is not a uuid, without a database read', async () => {
    await expect(
      getHajjRegistrationDetail({ ...input, registrationId: 'not-a-uuid' }),
    ).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(mocks.fetchHajjRegistrationRow).not.toHaveBeenCalled();
  });

  it('answers not found and reads nothing when the module is off', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    await expect(getHajjRegistrationDetail(input)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(mocks.fetchHajjRegistrationRow).not.toHaveBeenCalled();
  });
});

describe('openHajjSeasonReader', () => {
  const caller = { authHeader: AUTH_HEADER, organizationId: ORG_ID };

  it('returns the user client and the chosen season of the organisation', async () => {
    const reader = await openHajjSeasonReader({ ...caller, seasonSlug: 'hadj-juni-2026' });

    expect(reader.client).toBe(USER_CLIENT);
    expect(reader.season.id).toBe('season-1');
    expect(mocks.fetchHajjSeasonRows).toHaveBeenCalledWith(USER_CLIENT, ORG_ID);
  });

  it('takes the first season when none is named', async () => {
    const reader = await openHajjSeasonReader({ ...caller, seasonSlug: null });

    expect(reader.season.id).toBe('season-2');
  });

  it('answers not found for a season of another organisation', async () => {
    await expect(
      openHajjSeasonReader({ ...caller, seasonSlug: 'foreign-season' }),
    ).rejects.toBeInstanceOf(OrganizerNotFoundError);
  });

  it('answers not found when the organisation has no season', async () => {
    mocks.fetchHajjSeasonRows.mockResolvedValue([]);

    await expect(openHajjSeasonReader({ ...caller, seasonSlug: null })).rejects.toBeInstanceOf(
      OrganizerNotFoundError,
    );
  });

  it('answers not found when the module is off', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    await expect(openHajjSeasonReader({ ...caller, seasonSlug: null })).rejects.toBeInstanceOf(
      OrganizerNotFoundError,
    );
  });
});

describe('openHajjSeasonsReader', () => {
  const caller = { authHeader: AUTH_HEADER, organizationId: ORG_ID };

  it('returns the organisation, every season and the chosen one', async () => {
    const reader = await openHajjSeasonsReader({ ...caller, seasonSlug: 'hadj-juni-2026' });

    expect(reader.organizationId).toBe(ORG_ID);
    expect(reader.seasonRows).toHaveLength(2);
    expect(reader.season?.id).toBe('season-1');
  });

  it('returns no season, instead of failing, when the organisation has none', async () => {
    mocks.fetchHajjSeasonRows.mockResolvedValue([]);

    const reader = await openHajjSeasonsReader({ ...caller, seasonSlug: null });

    expect(reader.season).toBeNull();
  });
});

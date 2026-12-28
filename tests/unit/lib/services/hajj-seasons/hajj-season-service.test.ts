import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

// Card #683: the season service runs as the signed-in user. The organisation always comes from the
// session, a unique violation becomes a message next to a field, and a refusal by RLS (an admin
// may only read) becomes "geen rechten", never a fallback to the service role.

const ORG_ID = 'org-1';
const SEASON_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const USER_CLIENT = { marker: 'user-client' };
const AUTH_HEADER = 'Bearer access-token';
const CALLER = { authHeader: AUTH_HEADER, organizationId: ORG_ID };

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  listSeasonRows: vi.fn(),
  findSeasonRow: vi.fn(),
  findOrganizationSlug: vi.fn(),
  insertSeasonRow: vi.fn(),
  updateSeasonRow: vi.fn(),
  countWaitingForHajjPrices: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
}));
vi.mock('@/lib/repositories/hajj-price-subscription-repository', () => ({
  countWaitingForHajjPrices: mocks.countWaitingForHajjPrices,
}));
vi.mock('@/lib/repositories/hajj-season-admin-repository', () => ({
  listSeasonRows: mocks.listSeasonRows,
  findSeasonRow: mocks.findSeasonRow,
  findOrganizationSlug: mocks.findOrganizationSlug,
  insertSeasonRow: mocks.insertSeasonRow,
  updateSeasonRow: mocks.updateSeasonRow,
}));

const {
  createHajjSeason,
  getHajjSeason,
  listHajjSeasons,
  openWritableSeason,
  publishHajjSeason,
  unpublishHajjSeason,
  updateHajjSeason,
} = await import('@/lib/services/hajj-seasons/hajj-season-service');
const {
  HajjSeasonConflictError,
  HajjSeasonPermissionError,
  HajjSeasonRepositoryError,
  HajjSeasonStateError,
} = await import('@/lib/services/hajj-seasons/hajj-season-errors');

const FORM = {
  label: 'Hadj 2027',
  hijriYear: '1448',
  expectedStartDate: '2027-05-01',
  expectedEndDate: '2027-05-25',
  registrationOpensAt: '',
  registrationClosesAt: '',
  whatsappNumber: '',
  communityUrl: '',
  saudiPartnerNames: [],
  privacyUrl: '',
  passportCopyRequirement: 'required',
  photoRequirement: 'required',
  maxPersons: '10',
};

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: SEASON_ID,
    slug: 'hadj-mei-2027',
    label: 'Hadj 2027',
    hijri_year: 1448,
    status: 'draft',
    expected_start_date: '2027-05-01',
    expected_end_date: '2027-05-25',
    registration_opens_at: null,
    registration_closes_at: null,
    contact: {},
    saudi_partner_names: [],
    privacy_url: null,
    passport_copy_requirement: 'required',
    photo_requirement: 'required',
    max_persons: 10,
    hajj_registrations: [{ count: 0 }],
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ organizationId: ORG_ID });
  mocks.createBearerUserClient.mockReturnValue(USER_CLIENT);
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.findOrganizationSlug.mockResolvedValue('umrah-travel');
  mocks.countWaitingForHajjPrices.mockResolvedValue(0);
});

describe('listHajjSeasons', () => {
  it('reads the seasons of the authenticated organisation as the signed-in user', async () => {
    mocks.listSeasonRows.mockResolvedValue([row()]);

    const seasons = await listHajjSeasons(CALLER);

    expect(mocks.authenticateOrganizer).toHaveBeenCalledWith(AUTH_HEADER, ORG_ID);
    expect(mocks.createBearerUserClient).toHaveBeenCalledWith('access-token');
    expect(mocks.listSeasonRows).toHaveBeenCalledWith(USER_CLIENT, ORG_ID);
    expect(seasons).toHaveLength(1);
    expect(seasons[0]).toMatchObject({ id: SEASON_ID, name: 'Hadj mei 2027', status: 'draft' });
  });

  it('answers not found when the organisation has no Hajj module', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    await expect(listHajjSeasons(CALLER)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(mocks.listSeasonRows).not.toHaveBeenCalled();
  });
});

describe('getHajjSeason', () => {
  it('returns the form values and the public addresses of the season', async () => {
    mocks.findSeasonRow.mockResolvedValue(row());

    const detail = await getHajjSeason({ ...CALLER, seasonId: SEASON_ID });

    expect(mocks.findSeasonRow).toHaveBeenCalledWith(USER_CLIENT, ORG_ID, SEASON_ID);
    expect(detail.values.label).toBe('Hadj 2027');
    expect(detail.addresses.rihlaahPath).toBe('/hadj/umrah-travel/hadj-mei-2027');
  });

  it('tells how many wait for the prices, and stays readable without that number', async () => {
    mocks.findSeasonRow.mockResolvedValue(row({ hajj_registrations: [{ count: 4 }] }));
    mocks.countWaitingForHajjPrices.mockResolvedValueOnce(2);
    const request = { ...CALLER, seasonId: SEASON_ID };

    expect(await getHajjSeason(request)).toMatchObject({
      registrationCount: 4,
      waitingForPrices: 2,
    });
    expect(mocks.countWaitingForHajjPrices).toHaveBeenCalledWith(USER_CLIENT, SEASON_ID);

    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.countWaitingForHajjPrices.mockRejectedValueOnce(new Error('down'));
    expect((await getHajjSeason(request)).waitingForPrices).toBe(0);
  });

  it('answers not found for an unknown id, another organisation and a malformed id', async () => {
    mocks.findSeasonRow.mockResolvedValue(null);

    await expect(getHajjSeason({ ...CALLER, seasonId: SEASON_ID })).rejects.toBeInstanceOf(
      OrganizerNotFoundError,
    );
    await expect(getHajjSeason({ ...CALLER, seasonId: 'not-a-uuid' })).rejects.toBeInstanceOf(
      OrganizerNotFoundError,
    );
  });
});

describe('createHajjSeason', () => {
  it('inserts for the organisation of the session and leaves the slug to the database', async () => {
    mocks.insertSeasonRow.mockResolvedValue(row());

    const detail = await createHajjSeason({ ...CALLER, input: FORM });

    const [client, organizationId, payload] = mocks.insertSeasonRow.mock.calls[0];
    expect(client).toBe(USER_CLIENT);
    expect(organizationId).toBe(ORG_ID);
    expect(payload).not.toHaveProperty('slug');
    expect(payload).not.toHaveProperty('organization_id');
    expect(payload).toMatchObject({ label: 'Hadj 2027', hijri_year: 1448, contact: {} });
    expect(detail.id).toBe(SEASON_ID);
  });

  it('names the field of each unique violation', async () => {
    mocks.insertSeasonRow.mockRejectedValueOnce(
      new HajjSeasonRepositoryError(
        '23505',
        'duplicate key: "hajj_seasons_organization_hijri_year_key"',
      ),
    );
    await expect(createHajjSeason({ ...CALLER, input: FORM })).rejects.toMatchObject({
      field: 'hijriYear',
      message: 'Deze organisatie heeft al een seizoen voor dit Hijri-jaar.',
    });

    mocks.insertSeasonRow.mockRejectedValueOnce(
      new HajjSeasonRepositoryError('23505', 'duplicate key: "hajj_seasons_organization_slug_key"'),
    );
    const error = await createHajjSeason({ ...CALLER, input: FORM }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HajjSeasonConflictError);
    expect(error).toMatchObject({
      field: 'label',
      message: 'Er bestaat al een seizoen met deze naam en dit jaar.',
    });
  });

  it('turns a refusal by RLS into a permission error, without trying another client', async () => {
    mocks.insertSeasonRow.mockRejectedValue(
      new HajjSeasonRepositoryError('42501', 'new row violates row-level security policy'),
    );

    await expect(createHajjSeason({ ...CALLER, input: FORM })).rejects.toBeInstanceOf(
      HajjSeasonPermissionError,
    );
    expect(mocks.createBearerUserClient).toHaveBeenCalledTimes(1);
  });
});

describe('updateHajjSeason', () => {
  it('updates the season of the organisation and returns the new values', async () => {
    mocks.findSeasonRow.mockResolvedValue(row());
    mocks.updateSeasonRow.mockResolvedValue(row({ label: 'Hadj Premium 2027' }));

    const detail = await updateHajjSeason({ ...CALLER, seasonId: SEASON_ID, input: FORM });

    const [client, target, patch] = mocks.updateSeasonRow.mock.calls[0];
    expect(client).toBe(USER_CLIENT);
    expect(target).toEqual({ organizationId: ORG_ID, seasonId: SEASON_ID });
    expect(patch).not.toHaveProperty('slug');
    expect(patch).not.toHaveProperty('status');
    expect(detail.values.label).toBe('Hadj Premium 2027');
  });

  it('answers not found when the season is not one of the organisation', async () => {
    mocks.findSeasonRow.mockResolvedValue(null);

    await expect(
      updateHajjSeason({ ...CALLER, seasonId: SEASON_ID, input: FORM }),
    ).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(mocks.updateSeasonRow).not.toHaveBeenCalled();
  });

  it('says "geen rechten" when RLS lets the admin read the season but update no row', async () => {
    mocks.findSeasonRow.mockResolvedValue(row());
    mocks.updateSeasonRow.mockResolvedValue(null);

    await expect(
      updateHajjSeason({ ...CALLER, seasonId: SEASON_ID, input: FORM }),
    ).rejects.toMatchObject({
      name: 'HajjSeasonPermissionError',
      message: 'U heeft geen rechten om seizoenen te wijzigen.',
    });
  });

  it('maps a unique violation on update too', async () => {
    mocks.findSeasonRow.mockResolvedValue(row());
    mocks.updateSeasonRow.mockRejectedValue(
      new HajjSeasonRepositoryError('23505', '"hajj_seasons_organization_hijri_year_key"'),
    );

    await expect(
      updateHajjSeason({ ...CALLER, seasonId: SEASON_ID, input: FORM }),
    ).rejects.toMatchObject({ field: 'hijriYear' });
  });
});

describe('publishing', () => {
  it('publishes a draft and withdraws a published season', async () => {
    mocks.findSeasonRow.mockResolvedValueOnce(row({ status: 'draft' }));
    mocks.updateSeasonRow.mockResolvedValueOnce(row({ status: 'published' }));
    expect((await publishHajjSeason({ ...CALLER, seasonId: SEASON_ID })).status).toBe('published');
    expect(mocks.updateSeasonRow.mock.calls[0][2]).toEqual({ status: 'published' });

    mocks.findSeasonRow.mockResolvedValueOnce(row({ status: 'published' }));
    mocks.updateSeasonRow.mockResolvedValueOnce(row({ status: 'draft' }));
    expect((await unpublishHajjSeason({ ...CALLER, seasonId: SEASON_ID })).status).toBe('draft');
    expect(mocks.updateSeasonRow.mock.calls[1][2]).toEqual({ status: 'draft' });
  });

  it('writes nothing when the season already has the status', async () => {
    mocks.findSeasonRow.mockResolvedValue(row({ status: 'published' }));

    const detail = await publishHajjSeason({ ...CALLER, seasonId: SEASON_ID });

    expect(detail.status).toBe('published');
    expect(mocks.updateSeasonRow).not.toHaveBeenCalled();
  });

  it('refuses an archived season', async () => {
    mocks.findSeasonRow.mockResolvedValue(row({ status: 'archived' }));

    await expect(publishHajjSeason({ ...CALLER, seasonId: SEASON_ID })).rejects.toBeInstanceOf(
      HajjSeasonStateError,
    );
  });

  it('says "geen rechten" when RLS refuses the status change', async () => {
    mocks.findSeasonRow.mockResolvedValue(row({ status: 'draft' }));
    mocks.updateSeasonRow.mockResolvedValue(null);

    await expect(publishHajjSeason({ ...CALLER, seasonId: SEASON_ID })).rejects.toBeInstanceOf(
      HajjSeasonPermissionError,
    );
  });
});

// Card #764: before the service role deletes a season or mails its prices.
describe('openWritableSeason', () => {
  const REQUEST = { ...CALLER, seasonId: SEASON_ID };

  it('writes the status as it is, as the signed-in user', async () => {
    mocks.findSeasonRow.mockResolvedValue(row({ status: 'archived' }));
    mocks.updateSeasonRow.mockResolvedValue(row({ status: 'archived' }));

    const { opened, row: season } = await openWritableSeason(REQUEST);

    expect(opened.organizationId).toBe(ORG_ID);
    expect(season.status).toBe('archived');
    expect(mocks.updateSeasonRow).toHaveBeenCalledWith(
      USER_CLIENT,
      { organizationId: ORG_ID, seasonId: SEASON_ID },
      { status: 'archived' },
    );
  });

  it('refuses someone who may only read the season', async () => {
    mocks.findSeasonRow.mockResolvedValue(row());
    mocks.updateSeasonRow.mockResolvedValue(null);

    await expect(openWritableSeason(REQUEST)).rejects.toBeInstanceOf(HajjSeasonPermissionError);
  });
});

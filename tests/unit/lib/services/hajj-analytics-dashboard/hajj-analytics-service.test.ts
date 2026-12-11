/* eslint-disable no-magic-numbers -- expected values of the fixture */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

import { fixtureSummary } from '../../../../stubs/hajj-analytics-summary';

// Card #687: the analytics service reads as the signed-in user, names the organisation and answers
// "not found" for everything the caller may not see.

const CLIENT = { marker: 'user-client' };
const NOW = new Date('2026-12-11T12:00:00Z');
const CREATED_AT = '2026-11-01T09:00:00Z';

const mocks = vi.hoisted(() => ({
  openHajjSeasonsReader: vi.fn(),
  fetchHajjAnalyticsSeasonSource: vi.fn(),
  fetchHajjAnalyticsSummary: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/hajj-dashboard/hajj-dashboard-service', () => ({
  openHajjSeasonsReader: mocks.openHajjSeasonsReader,
}));
vi.mock('@/lib/repositories/hajj-analytics-repository', () => ({
  fetchHajjAnalyticsSeasonSource: mocks.fetchHajjAnalyticsSeasonSource,
  fetchHajjAnalyticsSummary: mocks.fetchHajjAnalyticsSummary,
}));

const { getHajjAnalytics } =
  await import('@/lib/services/hajj-analytics-dashboard/hajj-analytics-service');

const SEASON_ROW = {
  id: 'season-1',
  label: 'Hadj',
  slug: 'hadj-2027',
  hijri_year: 1448,
  status: 'published',
  expected_start_date: '2027-05-15',
  expected_end_date: null,
  hajj_registrations: [{ count: 55 }],
};

const SOURCE = {
  organization: {
    id: 'org-1',
    slug: 'voorbeeld',
    company_name: 'Voorbeeld Reizen',
    email: null,
    phone: null,
    hajj_enabled: true,
  },
  settings: null,
  season: {
    ...SEASON_ROW,
    organization_id: 'org-1',
    registration_opens_at: null,
    registration_closes_at: null,
    min_age: null,
    max_persons: 10,
    privacy_url: null,
    contact: null,
    saudi_partner_names: null,
    passport_copy_requirement: 'required',
    photo_requirement: 'required',
    content: null,
  },
  seasonCreatedAt: CREATED_AT,
};

const request = {
  authHeader: 'Bearer token',
  organizationId: 'org-1',
  seasonSlug: null,
  from: null,
  to: null,
  now: NOW,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.openHajjSeasonsReader.mockResolvedValue({
    client: CLIENT,
    organizationId: 'org-1',
    seasonRows: [SEASON_ROW],
    season: SEASON_ROW,
  });
  mocks.fetchHajjAnalyticsSeasonSource.mockResolvedValue(SOURCE);
  mocks.fetchHajjAnalyticsSummary.mockResolvedValue(fixtureSummary);
});

describe('getHajjAnalytics', () => {
  it('reads the summary of the chosen season as the signed-in user', async () => {
    const view = await getHajjAnalytics({ ...request, seasonSlug: 'hadj-2027' });

    expect(mocks.openHajjSeasonsReader).toHaveBeenCalledWith(
      expect.objectContaining({ authHeader: 'Bearer token', seasonSlug: 'hadj-2027' }),
    );
    expect(mocks.fetchHajjAnalyticsSeasonSource).toHaveBeenCalledWith(CLIENT, 'org-1', 'season-1');
    expect(view.kpis.visitors).toBe(300);
    expect(view.season?.slug).toBe('hadj-2027');
    expect(view.seasons).toHaveLength(1);
  });

  it('asks for the whole season, until a minute from now, when no period is given', async () => {
    await getHajjAnalytics(request);

    expect(mocks.fetchHajjAnalyticsSummary).toHaveBeenCalledWith(CLIENT, {
      seasonId: 'season-1',
      from: new Date(CREATED_AT),
      to: new Date(NOW.getTime() + 60_000),
    });
  });

  it('asks for the given period', async () => {
    const from = new Date('2026-12-01T00:00:00Z');
    const to = new Date('2026-12-08T00:00:00Z');

    await getHajjAnalytics({ ...request, from, to });

    expect(mocks.fetchHajjAnalyticsSummary).toHaveBeenCalledWith(CLIENT, {
      seasonId: 'season-1',
      from,
      to,
    });
  });

  it('uses the season texts for the step names', async () => {
    const view = await getHajjAnalytics(request);

    expect(view.stepProgress.phases.flatMap((phase) => phase.steps)).toHaveLength(11);
    expect(view.stepProgress.phases[0].title).toBe('Voorbereiden met Voorbeeld Reizen');
  });

  it('returns an empty view, and reads nothing more, for an organisation without a season', async () => {
    mocks.openHajjSeasonsReader.mockResolvedValue({
      client: CLIENT,
      organizationId: 'org-1',
      seasonRows: [],
      season: null,
    });

    const view = await getHajjAnalytics(request);

    expect(view.season).toBeNull();
    expect(view.seasons).toEqual([]);
    expect(mocks.fetchHajjAnalyticsSummary).not.toHaveBeenCalled();
  });

  it('answers not found when the database function returns null (the caller cannot see the season)', async () => {
    mocks.fetchHajjAnalyticsSummary.mockResolvedValue(null);

    await expect(getHajjAnalytics(request)).rejects.toBeInstanceOf(OrganizerNotFoundError);
  });

  it('answers not found when the season cannot be read', async () => {
    mocks.fetchHajjAnalyticsSeasonSource.mockResolvedValue(null);

    await expect(getHajjAnalytics(request)).rejects.toBeInstanceOf(OrganizerNotFoundError);
  });

  it('passes on the refusal of an unknown season or a disabled module', async () => {
    mocks.openHajjSeasonsReader.mockRejectedValue(new OrganizerNotFoundError('x'));

    await expect(getHajjAnalytics(request)).rejects.toBeInstanceOf(OrganizerNotFoundError);
  });
});

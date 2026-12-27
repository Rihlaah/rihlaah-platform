import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #756: the public Hajj pages of an organization whose website runs on the site API answer
// exactly like a season that does not exist (the not-found page, no redirect, no preview), on
// every host: /hadj/<org>/<season> is the one page behind the app host, the booking host and a
// custom booking domain.

const mocks = vi.hoisted(() => ({
  arePublicPagesOff: vi.fn(),
  findHajjOrganizationBySlug: vi.fn(),
  findHajjOrganizationSettings: vi.fn(),
  findHajjSeasonBySlug: vi.fn(),
  buildPublicHajjSeasonView: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND');
  }),
  permanentRedirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT ${path}`);
  }),
}));

vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  permanentRedirect: mocks.permanentRedirect,
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'book.rihlaah.com' }),
}));
vi.mock('@/lib/i18n/server/app-locale', () => ({ getAppLocale: async () => 'nl' }));
vi.mock('@/lib/i18n/server/translator', () => ({ translatorFor: async () => () => '' }));
vi.mock('@/lib/auth/organizer-caller', () => ({
  createCookieUserClientFor: vi.fn(),
  resolveOrganizerCaller: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  }),
}));
vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: mocks.arePublicPagesOff,
}));
vi.mock('@/lib/repositories/hajj-season-repository', () => ({
  findHajjOrganizationBySlug: mocks.findHajjOrganizationBySlug,
  findHajjOrganizationSettings: mocks.findHajjOrganizationSettings,
  findHajjSeasonBySlug: mocks.findHajjSeasonBySlug,
}));
vi.mock('@/lib/services/hajj/season-privacy-url', () => ({
  seasonPrivacyUrl: async () => 'https://reizen.test/privacy',
}));
vi.mock('@/lib/services/hajj/build-public-season-view', () => ({
  buildPublicHajjSeasonView: mocks.buildPublicHajjSeasonView,
}));
vi.mock('@/components/hajj/shell/HajjPageShell', () => ({ default: () => null }));

const { getPublicHajjSeason } = await import('@/lib/services/hajj/public-season-service');
const { requirePublicHajjSeason } = await import('@/lib/services/hajj/require-public-season');
const { default: HajjLayout, generateMetadata } =
  await import('@/app/(public)/hadj/[orgSlug]/[seasonSlug]/layout');

const ORGANIZATION = { id: 'org-1', slug: 'umrah-travel', hajj_enabled: true };
const PUBLISHED_SEASON = { id: 'season-1', slug: 'hadj-2027', status: 'published' };
const VIEW = { basePath: '/hadj/umrah-travel/hadj-2027', season: { label: 'Hadj 2027' } };

function params(seasonSlug = 'hadj-2027') {
  return Promise.resolve({ orgSlug: 'umrah-travel', seasonSlug });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.arePublicPagesOff.mockResolvedValue(false);
  mocks.findHajjOrganizationBySlug.mockResolvedValue(ORGANIZATION);
  mocks.findHajjOrganizationSettings.mockResolvedValue(null);
  mocks.findHajjSeasonBySlug.mockResolvedValue(PUBLISHED_SEASON);
  mocks.buildPublicHajjSeasonView.mockReturnValue({
    ...VIEW,
    organization: { name: 'Umrah Travel', faviconUrl: null },
    content: { heroIntro: '' },
    isPreview: false,
  });
});

describe('the Hajj page of an organization with public pages on', () => {
  it('shows the published season', async () => {
    expect(await getPublicHajjSeason('umrah-travel', 'hadj-2027')).not.toBeNull();
    expect(mocks.arePublicPagesOff).toHaveBeenCalledWith('org-1');
    const [{ season }] = mocks.buildPublicHajjSeasonView.mock.calls[0];
    expect(season).toEqual({ ...PUBLISHED_SEASON, privacy_url: 'https://reizen.test/privacy' });
  });
});

describe('the Hajj page of an organization with public pages off', () => {
  beforeEach(() => {
    mocks.arePublicPagesOff.mockResolvedValue(true);
  });

  it('has no season, as if it did not exist', async () => {
    expect(await getPublicHajjSeason('umrah-travel', 'hadj-2027')).toBeNull();
    expect(mocks.buildPublicHajjSeasonView).not.toHaveBeenCalled();
  });

  it('answers the page with the not-found page', async () => {
    await expect(requirePublicHajjSeason(params())).rejects.toThrow('NOT_FOUND');
  });

  it('answers an old month link with the not-found page, never a redirect to the season', async () => {
    await expect(requirePublicHajjSeason(params('hadj-mei-2027'))).rejects.toThrow('NOT_FOUND');
    expect(mocks.permanentRedirect).not.toHaveBeenCalled();
  });

  it('does not wrap the not-found page in the season layout', async () => {
    const children = 'the not-found page';

    const element = await HajjLayout({ children, params: params() });

    expect(element.props.children).toBe(children);
  });

  it('gives the layout the metadata of an unknown season', async () => {
    expect(await generateMetadata({ children: null, params: params() })).toEqual({
      robots: { index: false, follow: false },
    });
  });
});

describe('the Hajj page of a season that does not exist', () => {
  it('is answered the same way, so a gated page tells nothing', async () => {
    mocks.findHajjSeasonBySlug.mockResolvedValue(null);

    await expect(requirePublicHajjSeason(params())).rejects.toThrow('NOT_FOUND');
    expect(await generateMetadata({ children: null, params: params() })).toEqual({
      robots: { index: false, follow: false },
    });
  });
});

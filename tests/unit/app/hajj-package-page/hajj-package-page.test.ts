import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #768: the route /hadj/<org>/<season>/pakket. It is never indexed, sends no referrer and
// renders inside the private variant of the season shell (no analytics or tracker).

const mocks = vi.hoisted(() => ({
  findHajjPackagePage: vi.fn(),
  movedHajjPackagePath: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND');
  }),
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT ${path}`);
  }),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound, redirect: mocks.redirect }));
vi.mock('@/lib/i18n/server/app-locale', () => ({ getAppLocale: async () => 'nl' }));
vi.mock('@/lib/i18n/server/translator', () => ({
  translatorFor: async () => (key: string, values?: { organization: string }) =>
    `${key} ${values?.organization}`,
}));
vi.mock('@/lib/services/hajj-package/page/package-page', () => ({
  getHajjPackagePage: mocks.findHajjPackagePage,
  movedHajjPackagePath: mocks.movedHajjPackagePath,
}));
vi.mock('@/components/hajj/shell/HajjPageShell', () => ({ default: () => null }));
vi.mock('@/components/hajj/package/HajjPackagePage', () => ({ default: () => null }));

const { default: PackageRoute, generateMetadata } =
  await import('@/app/(public)/hadj/(package)/[orgSlug]/[seasonSlug]/pakket/page');
const { default: HajjPageShell } = await import('@/components/hajj/shell/HajjPageShell');

function view(checkoutTemplate: string | null = null) {
  return {
    organization: {
      name: 'Acme Reizen',
      slug: 'acme',
      email: 'info@acme.test',
      phone: null,
      checkoutTemplate,
      faviconUrl: null,
    },
    season: { slug: 'hadj-2027', label: 'Hadj 2027' },
    basePath: '/hadj/acme/hadj-2027',
  };
}

function props(searchParams: Record<string, string> = {}) {
  return {
    params: Promise.resolve({ orgSlug: 'acme', seasonSlug: 'hadj-2027' }),
    searchParams: Promise.resolve(searchParams),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findHajjPackagePage.mockResolvedValue(view());
  mocks.movedHajjPackagePath.mockResolvedValue(null);
});

describe('the metadata of the package page', () => {
  it('keeps the page out of search engines and sends no referrer', async () => {
    const metadata = await generateMetadata(props());

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe('no-referrer');
    expect(metadata.title).toBe('pageTitle Acme Reizen');
  });

  it('does the same for a page that does not exist', async () => {
    mocks.findHajjPackagePage.mockResolvedValue(null);

    const metadata = await generateMetadata(props());

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe('no-referrer');
  });
});

describe('the package page', () => {
  it('renders in the season shell without trackers', async () => {
    const element = await PackageRoute(props());

    expect(element.type).toBe(HajjPageShell);
    expect(element.props.isPrivate).toBe(true);
    expect(element.props.children.props).toEqual({
      orgSlug: 'acme',
      seasonSlug: 'hadj-2027',
      organization: { name: 'Acme Reizen', email: 'info@acme.test', phone: null },
      isDemoTravel: false,
      isCelebrity: false,
    });
  });

  it.each([
    ['celebrity-holidays-hajj', { isDemoTravel: false, isCelebrity: true }],
    ['demo-travel', { isDemoTravel: true, isCelebrity: false }],
  ])('tells the page which skin %s is', async (template, expected) => {
    mocks.findHajjPackagePage.mockResolvedValue(view(template));

    const element = await PackageRoute(props());

    expect(element.props.children.props).toMatchObject(expected);
  });

  it('moves an old month link to the new season, keeping the page and the query', async () => {
    mocks.findHajjPackagePage.mockResolvedValue(null);
    mocks.movedHajjPackagePath.mockResolvedValue('/hadj/acme/hadj-2027/pakket');

    await expect(PackageRoute(props({ token: 'abc' }))).rejects.toThrow(
      'REDIRECT /hadj/acme/hadj-2027/pakket?token=abc',
    );
  });

  it('is not found for an unknown organization or season', async () => {
    mocks.findHajjPackagePage.mockResolvedValue(null);

    await expect(PackageRoute(props())).rejects.toThrow('NOT_FOUND');
  });
});

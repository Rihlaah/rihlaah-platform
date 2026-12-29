import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type FakePackageDb,
  fakePackageDb,
  PACKAGE_ORG_ID,
  PACKAGE_ORGANIZATION_ROW,
  PACKAGE_SEASON_ID,
} from '../../../../stubs/hajj-package';

// Card #768: what the shell of the personal package page is built from. Unlike the other public Hajj
// pages it also exists for an organization whose public pages are off (the token is the gate).

const mocks = vi.hoisted(() => ({
  db: null as unknown,
  headers: new Headers(),
  arePublicPagesOff: vi.fn(async () => true),
}));

vi.mock('next/headers', () => ({ headers: async () => mocks.headers }));
vi.mock('@/lib/i18n/server/app-locale', () => ({ getAppLocale: async () => 'nl' }));
vi.mock('@/lib/i18n/server/translator', () => ({
  translatorFor: async () => (key: string) => key,
}));
vi.mock('@/lib/services/hajj/public-season-service', () => ({
  HAJJ_PUBLIC_HOST_HEADER: 'x-rihlaah-public-host',
}));
vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: mocks.arePublicPagesOff,
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => (mocks.db as FakePackageDb).client,
}));

const { findHajjPackagePage, movedHajjPackagePath } =
  await import('@/lib/services/hajj-package/page/package-page');

const SEASON = {
  id: PACKAGE_SEASON_ID,
  organization_id: PACKAGE_ORG_ID,
  label: 'Hadj 2027',
  slug: 'hadj-2027',
  hijri_year: 1448,
  expected_start_date: '2027-05-10',
  expected_end_date: '2027-06-02',
  registration_opens_at: null,
  registration_closes_at: null,
  status: 'published',
  min_age: null,
  max_persons: 4,
  privacy_url: null,
  contact: null,
  saudi_partner_names: null,
  passport_copy_requirement: 'optional',
  photo_requirement: 'optional',
  content: null,
  features: null,
};
const ORGANIZATION = { ...PACKAGE_ORGANIZATION_ROW, address: null, postal_code: null, city: null };

let db: FakePackageDb;

beforeEach(() => {
  vi.unstubAllEnvs();
  db = fakePackageDb();
  db.tables.organizations = [ORGANIZATION];
  db.tables.hajj_seasons = [SEASON];
  db.tables.organization_booking_settings = [
    { organization_id: PACKAGE_ORG_ID, branding_button_color: '#123456' },
  ];
  mocks.db = db;
  mocks.headers = new Headers({ host: 'book.rihlaah.com' });
});

describe('the view of the package page', () => {
  it('has the organization, its branding and the season', async () => {
    const view = await findHajjPackagePage('acme', 'hadj-2027');

    expect(view?.organization.name).toBe('Acme Reizen');
    expect(view?.organization.buttonColor).toBe('#123456');
    expect(view?.season.slug).toBe('hadj-2027');
    expect(view?.basePath).toBe('/hadj/acme/hadj-2027');
  });

  it('does not ask whether the public pages are off', async () => {
    await findHajjPackagePage('acme', 'hadj-2027');

    expect(mocks.arePublicPagesOff).not.toHaveBeenCalled();
  });

  it('exists with the Hajj module off, so the closed link can show the contact details', async () => {
    db.tables.organizations = [{ ...ORGANIZATION, hajj_enabled: false }];

    expect(await findHajjPackagePage('acme', 'hadj-2027')).not.toBeNull();
  });

  it.each(['draft', 'archived'])('exists for a %s season: the token decides', async (status) => {
    db.tables.hajj_seasons = [{ ...SEASON, status }];

    expect(await findHajjPackagePage('acme', 'hadj-2027')).not.toBeNull();
  });

  it('does not exist for an unknown or inactive organization', async () => {
    expect(await findHajjPackagePage('elsewhere', 'hadj-2027')).toBeNull();

    db.tables.organizations = [{ ...ORGANIZATION, status: 'suspended' }];
    expect(await findHajjPackagePage('acme', 'hadj-2027')).toBeNull();
  });

  it('does not exist for an unknown season', async () => {
    expect(await findHajjPackagePage('acme', 'hadj-2031')).toBeNull();
  });

  it('keeps links short on the organization’s own domain, also behind a proxy', async () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'hadj.acme.test=acme');
    mocks.headers = new Headers({
      host: 'app.rihlaah.com',
      'x-rihlaah-public-host': 'hadj.acme.test',
    });

    const view = await findHajjPackagePage('acme', 'hadj-2027');

    expect(view?.basePath).toBe('/hadj/hadj-2027');
  });
});

describe('an old link with the month in the season', () => {
  it('knows the new address of the package page', async () => {
    expect(await movedHajjPackagePath('acme', 'hadj-mei-2027')).toBe('/hadj/acme/hadj-2027/pakket');
  });

  it('has no new address for any other unknown season', async () => {
    expect(await movedHajjPackagePath('acme', 'hadj-2031')).toBeNull();
    expect(await movedHajjPackagePath('acme', 'hadj-mei-2031')).toBeNull();
  });
});

import { ORG_ID, OTHER_ORG_ID, siteTables } from './site-fixtures';

// Card #756: Hajj rows for the site API tests (the key's organization has the module on).

export const SEASON_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
export const OTHER_SEASON_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
export const DRAFT_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
export const FOREIGN_DRAFT_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
export const SEASON_SLUG = 'hadj-mei-2027';

export function hajjSeason(overrides: Record<string, unknown> = {}) {
  return {
    id: SEASON_ID,
    organization_id: ORG_ID,
    label: 'Hadj',
    slug: SEASON_SLUG,
    hijri_year: 1448,
    expected_start_date: '2027-05-14',
    expected_end_date: '2027-05-30',
    registration_opens_at: null,
    registration_closes_at: null,
    status: 'published',
    min_age: null,
    max_persons: 10,
    privacy_url: null,
    contact: { whatsapp_number: '+31600000000', community_url: null },
    saudi_partner_names: ['Partner A'],
    passport_copy_requirement: 'required',
    photo_requirement: 'required',
    content: null,
    ...overrides,
  };
}

export function hajjTables(
  options: { hajjEnabled?: boolean; seasons?: Record<string, unknown>[] } = {},
) {
  const tables = siteTables({
    organization: {
      slug: 'demo-travel',
      company_name: 'Demo Travel',
      email: 'info@demo.test',
      phone: null,
      hajj_enabled: options.hajjEnabled ?? true,
    },
  });
  return {
    ...tables,
    organizations: [
      ...tables.organizations,
      {
        id: OTHER_ORG_ID,
        slug: 'other',
        status: 'active',
        hajj_enabled: true,
        company_name: 'Other',
      },
    ],
    organization_booking_settings: [],
    hajj_seasons: options.seasons ?? [
      hajjSeason(),
      hajjSeason({ id: OTHER_SEASON_ID, organization_id: OTHER_ORG_ID, slug: 'other-season' }),
      hajjSeason({ id: 'season-draft', slug: 'concept', status: 'draft' }),
      hajjSeason({ id: 'season-archived', slug: 'hadj-2026', status: 'archived' }),
    ],
    hajj_registration_drafts: [
      { id: DRAFT_ID, season_id: SEASON_ID, token_hash: 'x', expires_at: '2999-01-01T00:00:00Z' },
      {
        id: FOREIGN_DRAFT_ID,
        season_id: OTHER_SEASON_ID,
        token_hash: 'x',
        expires_at: '2999-01-01T00:00:00Z',
      },
    ],
  };
}

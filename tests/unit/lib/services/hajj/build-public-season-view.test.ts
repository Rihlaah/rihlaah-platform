/* eslint-disable no-magic-numbers -- test fixtures use literal step numbers */
import { describe, expect, it } from 'vitest';

import { buildPublicHajjSeasonView } from '@/lib/services/hajj/build-public-season-view';
import { formatDutchDateRange } from '@/lib/services/hajj/hajj-season-dates';
import { resolveRegistrationState } from '@/lib/services/hajj/registration-state';

import type {
  HajjOrganizationRow,
  HajjOrganizationSettingsRow,
  HajjSeasonRow,
} from '@/lib/repositories/hajj-season-repository';

const ORGANIZATION: HajjOrganizationRow = {
  id: 'org-id',
  slug: 'test-org',
  company_name: 'Testreizen',
  email: 'info@example.test',
  phone: null,
  hajj_enabled: true,
  address: null,
  postal_code: null,
  city: null,
  coc_number: null,
  vat_number: null,
};

const SEASON: HajjSeasonRow = {
  id: 'season-id',
  organization_id: 'org-id',
  label: 'Hadj 2027',
  slug: '2027',
  hijri_year: 1448,
  expected_start_date: '2027-05-01',
  expected_end_date: '2027-05-25',
  registration_opens_at: null,
  registration_closes_at: null,
  status: 'published',
  min_age: null,
  max_persons: 10,
  privacy_url: ' ',
  contact: { whatsapp_number: '', community_url: null },
  saudi_partner_names: [],
  passport_copy_requirement: 'required',
  photo_requirement: 'required',
  content: null,
};

function build(overrides: Partial<HajjSeasonRow> = {}, template: string | null = null) {
  return buildPublicHajjSeasonView({
    organization: ORGANIZATION,
    settings: template ? ({ checkout_template: template } as HajjOrganizationSettingsRow) : null,
    season: { ...SEASON, ...overrides },
    basePath: '/hadj/test-org/2027',
    isPreview: false,
  });
}

describe('buildPublicHajjSeasonView', () => {
  it('shows the season label with the month of the start date', () => {
    expect(build().season.label).toBe('Hadj mei 2027');
  });

  it('never exposes database ids', () => {
    expect(JSON.stringify(build())).not.toMatch(/season-id|org-id/);
  });

  it('carries the packages overview it is given, and none without one', () => {
    const packages = { currency: 'SAR' as const, roomTypes: [], items: [] };
    const given = buildPublicHajjSeasonView({
      organization: ORGANIZATION,
      settings: null,
      season: SEASON,
      basePath: '/hadj/test-org/2027',
      isPreview: false,
      packages,
    });

    expect(given.packages).toBe(packages);
    expect(build().packages).toBeNull();
  });

  it('passes the cover picture of the booking page to the public view', () => {
    const settings = {
      checkout_template: null,
      favicon_url: null,
      branding_logo_url: null,
      branding_header_background_color: null,
      branding_background_color: null,
      branding_button_color: null,
      branding_text_color: null,
      branding_header_image_url: 'https://example.test/cover.jpg',
      ga_measurement_id: null,
      gtm_container_id: null,
      meta_pixel_id: null,
    };
    const view = buildPublicHajjSeasonView({
      organization: ORGANIZATION,
      settings,
      season: SEASON,
      basePath: '/hadj/test-org/2027',
      isPreview: false,
    });
    expect(view.organization.headerImageUrl).toBe('https://example.test/cover.jpg');
    expect(build().organization.headerImageUrl).toBeNull();
  });

  it('turns empty contact values into null so the elements hide', () => {
    const { season } = build();
    expect(season.whatsappNumber).toBeNull();
    expect(season.communityUrl).toBeNull();
    expect(season.privacyUrl).toBeNull();
  });

  it('fills the placeholders with the organisation and season values', () => {
    const view = build();
    expect(view.content.trust.title).toBe('Zo helpen we je');
    expect(view.content.price.title).toBe('Prijzen Hadj mei 2027');
    expect(JSON.stringify(view)).not.toMatch(/\{[a-zA-Z]+\}/);
  });

  it('never asks a photo as required, whatever the season says', () => {
    const { season } = build();

    expect(season.photoRequirement).toBe('optional');
    expect(season.passportCopyRequirement).toBe('optional');
    expect(build({ photo_requirement: 'hidden' }).season.photoRequirement).toBe('hidden');
  });

  it('resolves 11 numbered steps in contract order', () => {
    const { steps } = build();
    expect(steps).toHaveLength(11);
    expect(steps.map((step) => step.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(steps[3].key).toBe('paspoort-en-pasfoto');
    expect(steps[5].nextLabel).toBe('Ik ben goedgekeurd, verder');
    expect(steps.map((step) => step.phase)).toEqual([1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3]);
  });

  it('step 9 lists the partner names, or says we will tell them', () => {
    const withPartners = build({ saudi_partner_names: ['Alfa', 'Beta', 'Gamma'] });
    expect(withPartners.steps[8].how.join(' ')).toContain(
      'Zoek in de lijst naar: Alfa, Beta en Gamma.',
    );
    const without = build();
    expect(without.steps[8].how.join(' ')).toContain(
      'Wij laten je weten welke aanbieder je kiest.',
    );
  });

  it('does not double the full stop after a partner name that ends in one', () => {
    const view = build({ saudi_partner_names: ['Example Co.'] });
    expect(view.steps[8].how.join(' ')).toContain('Zoek in de lijst naar: Example Co.');
    expect(view.steps[8].how.join(' ')).not.toContain('Co..');
  });

  it('uses stored overrides field by field and falls back for broken ones', () => {
    const view = build({
      content: {
        hero_intro: 'Eigen intro voor {orgName}',
        faq: [{ q: 'Vraag?', a: 'Antwoord.' }],
        trust: 5,
      },
    });
    expect(view.content.heroIntro).toBe('Eigen intro voor Testreizen');
    expect(view.content.faq).toEqual([{ question: 'Vraag?', answer: 'Antwoord.' }]);
    expect(view.content.trust.items.length).toBeGreaterThan(0);
  });

  it('states no price, quota or recognition claims', () => {
    const text = JSON.stringify(build());
    expect(text).not.toMatch(/€|loting|erkend|officieel erkend|jaar ervaring/i);
  });

  it.each(['celebrity-holidays-hajj', 'celebrity-holidays-hadj'])(
    'uses Celebrity Hajj’s personal tone for the %s template only',
    (template) => {
      const view = build({}, template);
      expect(view.content.heroTitle).toBe('Jouw hadj begint in het hart');
      expect(view.content.heroIntro).toContain('spirituele');
      expect(view.content.trust.title).toBe('Met een gerust hart met ons op weg');
      expect(JSON.stringify([view.content, view.steps])).not.toMatch(/\b(?:u|uw|uzelf)\b/i);
      expect(JSON.stringify([view.content, view.steps])).not.toContain('Testreizen');
      expect(JSON.stringify(view.steps)).not.toMatch(/\{[a-zA-Z]+\}/);
      expect(view.steps.map((step) => step.key)).toEqual(build().steps.map((step) => step.key));
      expect(view.steps[3].nusukLabel).toBe('Upload your Documents');
      expect(JSON.stringify(view)).not.toMatch(/Diwan|€|jaar ervaring|exclusieve samenwerking/i);
      const processOf = (steps: typeof view.steps) =>
        steps.map(
          ({ key, number, phase, place, nusukLabel, cta, nextLabel, nusukRequirements }) => ({
            key,
            number,
            phase,
            place,
            nusukLabel,
            cta,
            nextLabel,
            nusukRequirements,
          }),
        );
      expect(processOf(view.steps)).toEqual(processOf(build().steps));
      expect(build().content.heroTitle).toBe('Je hadj, stap voor stap');
    },
  );

  it.each(['basic', 'demo-travels', 'unknown-template'])(
    'does not apply Celebrity Hajj copy to %s',
    (template) => expect(build({}, template).content.heroTitle).toBe('Je hadj, stap voor stap'),
  );

  it('says only for Celebrity Hajj that the prices are live on Nusuk', () => {
    const celebrity = JSON.stringify(build({}, 'celebrity-holidays-hajj'));
    expect(celebrity).toContain('Ze staan nu live op Nusuk.');
    expect(celebrity).not.toContain('nog niet bekend');
    const other = JSON.stringify(build());
    expect(other).toContain('nog niet bekend');
    expect(other).not.toContain('live op Nusuk');
  });

  it('keeps stored editorial overrides above the Celebrity Hajj defaults', () => {
    const view = build({ content: { hero_title: 'Een eigen titel' } }, 'celebrity-holidays-hajj');
    expect(view.content.heroTitle).toBe('Een eigen titel');
    expect(view.content.guideIntro).toContain('je voortgang');
  });
});

describe('registration state', () => {
  const window = {
    registrationOpensAt: '2026-12-10T00:00:00Z',
    registrationClosesAt: '2027-03-01T00:00:00Z',
  };

  it('is not yet open before, open between and closed after', () => {
    expect(resolveRegistrationState(window, new Date('2026-12-01T00:00:00Z'))).toBe('not_yet_open');
    expect(resolveRegistrationState(window, new Date('2027-01-01T00:00:00Z'))).toBe('open');
    expect(resolveRegistrationState(window, new Date('2027-03-01T00:00:00Z'))).toBe('closed');
  });

  it('treats a missing side as unbounded', () => {
    expect(
      resolveRegistrationState({ registrationOpensAt: null, registrationClosesAt: null }),
    ).toBe('open');
  });
});

describe('formatDutchDateRange', () => {
  it('shows the year once inside one year', () => {
    expect(formatDutchDateRange('2027-05-01', '2027-05-25')).toBe('1 mei – 25 mei 2027');
  });

  it('shows both years across a year change', () => {
    expect(formatDutchDateRange('2026-12-30', '2027-01-10')).toBe(
      '30 december 2026 – 10 januari 2027',
    );
  });
});

import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { buildPublicHajjSeasonView } from '@/lib/services/hajj/build-public-season-view';
import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';
import { joinNames } from '@/lib/services/hajj/season-text-interpolation';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type {
  HajjOrganizationRow,
  HajjOrganizationSettingsRow,
  HajjSeasonRow,
} from '@/lib/repositories/hajj-season-repository';
import type { SeasonLanguage } from '@/lib/services/hajj/season-language';

// Card #703: the default texts of the generic Hajj page in English and Arabic. An organization
// with its own Hajj template stays Dutch whatever language is passed.

const STEP_COUNT = 11;

const ORGANIZATION: HajjOrganizationRow = {
  id: 'org-id',
  slug: 'test-org',
  company_name: 'Testreizen',
  email: null,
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
  privacy_url: null,
  contact: null,
  saudi_partner_names: [],
  passport_copy_requirement: 'required',
  photo_requirement: 'required',
  content: null,
};

async function languageOf(locale: EnabledLocale): Promise<SeasonLanguage> {
  return { locale, translate: await translatorFor(locale, 'hajj.public.defaults') };
}

function build(
  language: SeasonLanguage | undefined,
  overrides: Partial<HajjSeasonRow> = {},
  template: string | null = null,
) {
  return buildPublicHajjSeasonView({
    organization: ORGANIZATION,
    settings: template ? ({ checkout_template: template } as HajjOrganizationSettingsRow) : null,
    season: { ...SEASON, ...overrides },
    basePath: '/hadj/test-org/2027',
    isPreview: false,
    language,
  });
}

function everyText(view: ReturnType<typeof build>): string[] {
  return collectStrings({ content: view.content, steps: view.steps });
}

function collectStrings(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(collectStrings);
  }
  return value && typeof value === 'object' ? Object.values(value).flatMap(collectStrings) : [];
}

describe('the default texts in the visitor’s language', () => {
  it.each(['nl', 'en', 'ar'] as const)(
    '%s: fills every placeholder in all 11 steps',
    async (locale) => {
      const view = build(await languageOf(locale), {
        saudi_partner_names: ['Alpha Tours', 'Beta'],
      });

      expect(view.steps).toHaveLength(STEP_COUNT);
      expect(everyText(view).filter((text) => /\{[A-Za-z]+\}/.test(text))).toEqual([]);
    },
  );

  it('reads English in English and keeps the organization name and the Nusuk button names', async () => {
    const view = build(await languageOf('en'), { saudi_partner_names: ['Alpha Tours', 'Beta'] });

    expect(view.content.heroTitle).toBe('Your Hajj, step by step');
    expect(view.content.trust.title).toBe('How Testreizen helps you');
    expect(view.content.price.title).toBe('Prices Hadj May 2027');
    expect(view.steps[0]).toMatchObject({
      title: 'Register with Testreizen',
      durationLabel: '10 min',
    });
    expect(view.steps[2]?.how[0]).toBe('Go to hajj.nusuk.sa and choose [[Start Registration]].');
    expect(view.steps[3]?.nusukLabel).toBe('Upload your Documents');
    expect(view.steps[8]?.how[1]).toBe('Look for this in the list: Alpha Tours and Beta.');
  });

  it('writes the Nusuk photo limits as English prose', async () => {
    const view = build(await languageOf('en'));

    expect(view.steps[1]?.nusukRequirements).toEqual([
      'Passport photo: PNG, exactly 480 × 640 pixels, at most 1 MB, on a white background.',
      'Passport: JPG, longest side at most 1200 pixels and at most 1 MB. A PDF is not accepted.',
    ]);
  });

  it('reads Arabic with Western digits and isolates the numbers that must stay left to right', async () => {
    const view = build(await languageOf('ar'), { saudi_partner_names: ['Alpha Tours', 'Beta'] });

    expect(view.content.heroTitle).toBe('حجك خطوة بخطوة');
    expect(view.content.guideTitle).toBe('التسجيل في 11 خطوة');
    expect(view.steps[0]?.durationLabel).toBe('10 دقائق');
    expect(view.steps[1]?.nusukRequirements[0]).toContain('⁨480 × 640⁩');
    expect(view.steps[8]?.how[1]).toBe('ابحث في القائمة عن: ⁨Alpha Tours⁩ و⁨Beta⁩.');
    expect(view.content.trust.title).toBe('كيف تساعدك ⁨Testreizen⁩');
    expect(everyText(view).join(' ')).not.toMatch(/[٠-٩]/);
  });

  it('shows the season dates in the language of the visitor', async () => {
    expect(build(await languageOf('nl')).season.expectedStartDate).toBe('2027-05-01');
    expect(build(await languageOf('en')).content.price.title).toContain('May 2027');
    expect(build(await languageOf('nl')).content.price.title).toBe('Prijzen Hadj mei 2027');
  });

  it.each(['celebrity-holidays-hajj', 'celebrity-holidays-hadj'])(
    'keeps an organization with its own Hajj template (%s) in Dutch',
    async (template) => {
      const view = build(await languageOf('ar'), {}, template);

      expect(view).toEqual(build(undefined, {}, template));
      expect(view.season.label).toBe('Hadj mei 2027');
      expect(view.steps[0]?.title).toBe('Aanmelden bij Testreizen');
    },
  );

  it('treats an unknown template like the generic page', async () => {
    expect(build(await languageOf('en'), {}, 'basic').content.heroTitle).toBe(
      'Your Hajj, step by step',
    );
  });

  it('shows what the organization typed as it is typed, in every language', async () => {
    const content = { hero_title: 'Eigen titel', faq: [{ q: 'Vraag?', a: 'Antwoord.' }] };
    const view = build(await languageOf('en'), { content });

    expect(view.content.heroTitle).toBe('Eigen titel');
    expect(view.content.faq).toEqual([{ question: 'Vraag?', answer: 'Antwoord.' }]);
    expect(view.content.heroBody).toBe(
      'Registering is free and commits you to nothing. If you get stuck anywhere, we will help you.',
    );
  });
});

describe('seasonDisplayLabel in a language', () => {
  it('writes the month in the visitor’s language and keeps the typed name', () => {
    expect(seasonDisplayLabel('Hadj 2027', '2027-05-01')).toBe('Hadj mei 2027');
    expect(seasonDisplayLabel('Hadj 2027', '2027-05-01', 'en')).toBe('Hadj May 2027');
    expect(seasonDisplayLabel('Hadj 2027', '2027-05-01', 'ar')).toBe('Hadj مايو 2027');
  });

  it('drops a Dutch month the organization typed, and falls back to "Hadj"', () => {
    expect(seasonDisplayLabel('Premium mei 2027', '2027-05-01', 'en')).toBe('Premium May 2027');
    expect(seasonDisplayLabel('2027', '2027-05-01', 'en')).toBe('Hadj May 2027');
  });
});

describe('joinNames in a language', () => {
  it('joins with the word and separator of the language', async () => {
    const names = ['A', 'B', 'C'];

    expect(joinNames(names)).toBe('A, B en C');
    expect(joinNames(names, await languageOf('en'))).toBe('A, B and C');
    expect(joinNames(names, await languageOf('ar'))).toBe('A، B وC');
    expect(joinNames(['A'], await languageOf('en'))).toBe('A');
    expect(joinNames([], await languageOf('en'))).toBe('');
  });
});

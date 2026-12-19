/* eslint-disable no-magic-numbers -- expected values of the fixture */
import { describe, expect, it } from 'vitest';

import { buildPublicHajjSeasonView } from '@/lib/services/hajj/build-public-season-view';
import { buildAnalyticsView } from '@/lib/services/hajj-analytics-dashboard/build-analytics-view';
import { toAnalyticsSeasonContent } from '@/lib/services/hajj-analytics-dashboard/season-content-mapper';

import {
  emptySummary,
  fixtureSummary,
  seasonContent,
} from '../../../../stubs/hajj-analytics-summary';

// Card #687: the whole view, and the season texts it is built from.

const SEASON = { id: 's1', slug: 'hadj-2027', name: 'Hadj mei 2027', registrationCount: 55 };

describe('buildAnalyticsView', () => {
  it('combines every block of the page', () => {
    const view = buildAnalyticsView({
      summary: fixtureSummary,
      season: seasonContent(),
      seasons: [SEASON],
      selected: SEASON,
    });

    expect(view.kpis.visitors).toBe(300);
    expect(view.funnel.rows).toHaveLength(6);
    expect(view.stepProgress.phases).toHaveLength(3);
    expect(view.daily).toHaveLength(10);
    expect(view.firstEventAt).toBe('2026-12-02T08:14:03+00:00');
  });

  it('builds an empty but complete view for a season without events', () => {
    const view = buildAnalyticsView({
      summary: emptySummary(),
      season: seasonContent(),
      seasons: [SEASON],
      selected: SEASON,
    });

    expect(view.firstEventAt).toBeNull();
    expect(view.devices.map((row) => row.visitors)).toEqual([0, 0, 0]);
    expect(view.sources.map((row) => row.visitors)).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe('toAnalyticsSeasonContent', () => {
  const seasonRow = {
    id: 's1',
    organization_id: 'o1',
    label: 'Hadj',
    slug: 'hadj-2027',
    hijri_year: 1448,
    expected_start_date: '2027-05-15',
    expected_end_date: '2027-06-01',
    registration_opens_at: null,
    registration_closes_at: null,
    status: 'published' as const,
    min_age: null,
    max_persons: 10,
    privacy_url: null,
    contact: null,
    saudi_partner_names: null,
    passport_copy_requirement: 'hidden' as const,
    photo_requirement: 'required' as const,
    content: null,
  };
  const organization = {
    id: 'o1',
    slug: 'voorbeeld',
    company_name: 'Voorbeeld Reizen',
    email: null,
    phone: null,
    hajj_enabled: true,
    address: null,
    postal_code: null,
    city: null,
    coc_number: null,
    vat_number: null,
  };

  it('uses the texts the visitors saw, with the organisation name filled in', () => {
    const content = toAnalyticsSeasonContent(
      buildPublicHajjSeasonView({
        organization,
        settings: null,
        season: seasonRow,
        basePath: '',
        isPreview: false,
      }),
    );

    expect(content.steps).toHaveLength(11);
    expect(content.phaseTitles[0]).toBe('Voorbereiden met Voorbeeld Reizen');
    expect(content.faqQuestions[0]).toBe('Wat is Nusuk?');
  });

  it('marks a hidden document so the funnel leaves it out', () => {
    const content = toAnalyticsSeasonContent(
      buildPublicHajjSeasonView({
        organization,
        settings: null,
        season: seasonRow,
        basePath: '',
        isPreview: false,
      }),
    );

    expect(content.hasPassportStep).toBe(false);
    expect(content.hasPhotoStep).toBe(true);
  });
});

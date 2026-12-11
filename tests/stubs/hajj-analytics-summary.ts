import { DEFAULT_SEASON_CONTENT } from '@/lib/services/hajj/default-season-content';
import { resolveDefaultSteps } from '@/lib/services/hajj/resolve-season-content';

import summaryFixture from '../fixtures/hajj-analytics-summary.json';

import type {
  AnalyticsSeasonContent,
  HajjAnalyticsEventRow,
  HajjAnalyticsSummary,
} from '@/lib/services/hajj-analytics-dashboard/analytics-types';

// Card #687: test data of the analytics mappers. The fixture is a realistic summary (300 visitors,
// every event type, the 11 default steps); the helpers shape small variations of it.

export const fixtureSummary = summaryFixture as unknown as HajjAnalyticsSummary;

const DEFAULT_VARIABLES = { orgName: 'Voorbeeld Reizen' };

export function seasonContent(
  overrides: Partial<AnalyticsSeasonContent> = {},
): AnalyticsSeasonContent {
  return {
    steps: resolveDefaultSteps(DEFAULT_VARIABLES).map(({ key, number, phase, title }) => ({
      key,
      number,
      phase,
      title,
    })),
    phaseTitles: DEFAULT_SEASON_CONTENT.phases,
    faqQuestions: DEFAULT_SEASON_CONTENT.faq.map((item) => item.question),
    hasPhotoStep: true,
    hasPassportStep: true,
    ...overrides,
  };
}

export function eventRow(partial: Partial<HajjAnalyticsEventRow>): HajjAnalyticsEventRow {
  return {
    event_type: 'page_view',
    step_key: null,
    target: null,
    visitors: 0,
    count: 0,
    ...partial,
  };
}

export function summaryWith(
  events: HajjAnalyticsEventRow[],
  overrides: Partial<HajjAnalyticsSummary> = {},
): HajjAnalyticsSummary {
  return { ...emptySummary(), events, ...overrides };
}

export function emptySummary(): HajjAnalyticsSummary {
  return {
    season_id: '00000000-0000-4000-8000-000000000001',
    visitors: 0,
    registrations: 0,
    travellers: 0,
    first_event_at: null,
    events: [],
    daily: [],
    sources: [],
    devices: [],
  };
}

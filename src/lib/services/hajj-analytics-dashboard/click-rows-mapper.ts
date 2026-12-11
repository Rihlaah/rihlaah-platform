import { eventsOfType } from './summary-lookups';

import type {
  AnalyticsSeasonContent,
  HajjAnalyticsEventRow,
  HajjAnalyticsSummary,
  HajjClickRow,
} from './analytics-types';

// Card #687: "Waar klikken bezoekers op". Every click event becomes one readable row; an unknown
// step key or target gets a plain fallback label, never an error.

const CLICK_TYPES = [
  'whatsapp_click',
  'step_link_click',
  'faq_open',
  'hero_click',
  'community_link_click',
  'photo_tool_open',
] as const;

const WHATSAPP_LABELS: Record<string, string> = {
  floating: 'WhatsApp-knop (zwevend)',
  help: 'WhatsApp bij hulp',
  submit_feedback: 'WhatsApp na foutmelding',
};

const HERO_LABELS: Record<string, string> = {
  register: 'Knop Aanmelden bovenaan',
  community: 'WhatsApp-community bovenaan',
};

const PHOTO_TOOL_LABELS: Record<string, string> = {
  pasfoto: 'Fototool geopend: pasfoto',
  passport: 'Fototool geopend: paspoortkopie',
};

const FAQ_TARGET = /^q(\d+)$/;

function stepOf(season: AnalyticsSeasonContent, stepKey: string | null) {
  return season.steps.find((step) => step.key === stepKey);
}

function whatsappLabel(row: HajjAnalyticsEventRow, season: AnalyticsSeasonContent): string {
  if (row.target === 'step') {
    const step = stepOf(season, row.step_key);
    return step ? `WhatsApp bij stap ${step.number}` : 'WhatsApp bij een stap';
  }
  return WHATSAPP_LABELS[row.target ?? ''] ?? 'WhatsApp-link';
}

function stepLinkLabel(row: HajjAnalyticsEventRow, season: AnalyticsSeasonContent): string {
  const step = stepOf(season, row.step_key);
  return step ? `Link in stap ${step.number}: ${step.title}` : 'Link in een stap';
}

function faqLabel(row: HajjAnalyticsEventRow, season: AnalyticsSeasonContent): string {
  const number = Number(FAQ_TARGET.exec(row.target ?? '')?.[1]);
  if (!Number.isInteger(number) || number < 1) {
    return 'FAQ-vraag';
  }
  const question = season.faqQuestions[number - 1];
  return question ? `FAQ: ${question}` : `FAQ-vraag ${number}`;
}

function communityLabel(row: HajjAnalyticsEventRow): string {
  const place = (row.target ?? '').replace(/[-_]+/g, ' ').trim();
  return place ? `Community-link: ${place}` : 'Community-link';
}

function labelOf(row: HajjAnalyticsEventRow, season: AnalyticsSeasonContent): string {
  switch (row.event_type) {
    case 'whatsapp_click':
      return whatsappLabel(row, season);
    case 'step_link_click':
      return stepLinkLabel(row, season);
    case 'faq_open':
      return faqLabel(row, season);
    case 'hero_click':
      return HERO_LABELS[row.target ?? ''] ?? 'Knop bovenaan';
    case 'community_link_click':
      return communityLabel(row);
    default:
      return PHOTO_TOOL_LABELS[row.target ?? ''] ?? 'Fototool geopend';
  }
}

function compareRanking(first: HajjClickRow, second: HajjClickRow): number {
  return (
    second.visitors - first.visitors ||
    second.clicks - first.clicks ||
    first.label.localeCompare(second.label, 'nl')
  );
}

/** All click rows, the most visitors first. The page shows the top 10 and a "show all" toggle. */
export function toClickRows(
  summary: HajjAnalyticsSummary,
  season: AnalyticsSeasonContent,
): HajjClickRow[] {
  return CLICK_TYPES.flatMap((type) => eventsOfType(summary.events, type))
    .map((row) => ({ label: labelOf(row, season), visitors: row.visitors, clicks: row.count }))
    .sort(compareRanking);
}

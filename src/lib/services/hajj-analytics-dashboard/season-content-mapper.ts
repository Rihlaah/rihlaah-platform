import type { AnalyticsSeasonContent } from './analytics-types';
import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Card #687: what the analytics need from the season's resolved public content (the texts the
// visitors saw, so a brand's own step titles show up here too).

export function toAnalyticsSeasonContent(view: PublicHajjSeasonView): AnalyticsSeasonContent {
  return {
    steps: view.steps.map(({ key, number, phase, title }) => ({ key, number, phase, title })),
    phaseTitles: view.content.phases,
    faqQuestions: view.content.faq.map((item) => item.question),
    hasPhotoStep: view.season.photoRequirement !== 'hidden',
    hasPassportStep: view.season.passportCopyRequirement !== 'hidden',
  };
}

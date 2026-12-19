import { dutchText } from '@/lib/i18n/dutch-text';

import { keepPlaceholders } from './default-season-placeholders';
import { defaultStepTemplates } from './default-season-steps';

import type { Translate } from '@/lib/i18n/translate';
import type { HajjSeasonContent, HajjTrustItem } from '@/lib/types/hajj';

// Code defaults for a season whose `content` column is NULL (card #683, phase 1). The text is in
// the catalog (hajj.public.defaults, card #703): Dutch u-form, English and Arabic. Placeholders:
// {orgName} {seasonLabel} {partnerNames} {partnerLine} {dates} {hijriYear} and the Nusuk spec
// labels. No prices, no quota claims, no statements about the organisation beyond what it does here.

const TRUST_ITEM_COUNT = 4;
const PHASE_COUNT = 3;
const FAQ_ITEM_COUNT = 6;

function numbered(length: number): number[] {
  return Array.from({ length }, (_, index) => index + 1);
}

function trustItemOf(text: Translate, position: number): HajjTrustItem {
  const at = (field: string) => text(`content.trust.items.${position}.${field}`);
  return { title: at('title'), subtitle: at('subtitle'), text: at('text') };
}

function faqItemOf(text: Translate, position: number) {
  return {
    question: text(`content.faq.${position}.question`),
    answer: text(`content.faq.${position}.answer`),
  };
}

/** The default landing texts in the language of `defaults` (a hajj.public.defaults translator). */
export function defaultSeasonContent(defaults: Translate): HajjSeasonContent {
  const text = keepPlaceholders(defaults);
  return {
    heroTitle: text('content.heroTitle'),
    heroIntro: text('content.heroIntro'),
    heroBody: text('content.heroBody'),
    trust: {
      title: text('content.trust.title'),
      intro: text('content.trust.intro'),
      items: numbered(TRUST_ITEM_COUNT).map((position) => trustItemOf(text, position)),
    },
    price: { title: text('content.price.title'), text: text('content.price.text') },
    phases: numbered(PHASE_COUNT).map((position) => text(`content.phases.${position}`)),
    guideTitle: text('content.guideTitle'),
    guideIntro: text('content.guideIntro'),
    faq: numbered(FAQ_ITEM_COUNT).map((position) => faqItemOf(text, position)),
    ritualGuideUrl: null,
    team: { guides: [], reviews: [] },
    days: null,
    customQuestions: [],
  };
}

const DUTCH_DEFAULTS = dutchText('hajj.public.defaults');

export const DEFAULT_STEP_TEMPLATES = defaultStepTemplates(DUTCH_DEFAULTS);
export const DEFAULT_SEASON_CONTENT = defaultSeasonContent(DUTCH_DEFAULTS);

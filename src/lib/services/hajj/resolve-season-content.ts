import { DEFAULT_SEASON_CONTENT, DEFAULT_STEP_TEMPLATES } from './default-season-content';
import { interpolateText, type SeasonTextVariables } from './season-text-interpolation';

import type {
  HajjCustomQuestion,
  HajjDayContent,
  HajjFaqItem,
  HajjSeasonContent,
  HajjStep,
  HajjStepCopy,
  HajjStepCta,
  HajjTeamGuide,
  HajjTeamReview,
  HajjTrustItem,
} from '@/lib/types/hajj';

type RawContent = Record<string, unknown>;

function asRecord(value: unknown): RawContent | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as RawContent) : null;
}

function textOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function listOf<T>(value: unknown, isItem: (entry: unknown) => entry is T, fallback: T[]): T[] {
  if (!Array.isArray(value)) {
    return fallback;
  }
  const items = value.filter(isItem);
  return items.length > 0 ? items : fallback;
}

function isTrustItem(entry: unknown): entry is HajjTrustItem {
  const record = asRecord(entry);
  return typeof record?.title === 'string' && typeof record?.text === 'string';
}

// Stored items from before the gold sub-title existed have none: nothing is shown for it.
function withSubtitle(item: HajjTrustItem): HajjTrustItem {
  return { ...item, subtitle: typeof item.subtitle === 'string' ? item.subtitle : null };
}

function isFaqItem(entry: unknown): entry is HajjFaqItem {
  const record = asRecord(entry);
  return typeof record?.question === 'string' && typeof record?.answer === 'string';
}

// The stored content is snake_case (contract §4, `faq` entries as {q, a}).
function normalizeFaq(value: unknown): unknown {
  if (!Array.isArray(value)) {
    return value;
  }
  return value.map((entry) => {
    const record = asRecord(entry);
    return record && 'q' in record ? { question: record.q, answer: record.a } : entry;
  });
}

function mergeTrust(raw: unknown, fallback: HajjSeasonContent['trust']) {
  const record = asRecord(raw);
  return {
    title: textOr(record?.title, fallback.title),
    intro: textOr(record?.intro, fallback.intro),
    items: listOf(record?.items, isTrustItem, fallback.items).map(withSubtitle),
  };
}

function mergePrice(raw: unknown, fallback: HajjSeasonContent['price']) {
  const record = asRecord(raw);
  return {
    title: textOr(record?.title, fallback.title),
    text: textOr(record?.text, fallback.text),
  };
}

type StoredGuide = Omit<HajjTeamGuide, 'photo'> & { photo?: unknown };

function isTeamGuide(entry: unknown): entry is StoredGuide {
  const record = asRecord(entry);
  return ['name', 'role', 'text', 'languages'].every((key) => typeof record?.[key] === 'string');
}

// Only a secure address is a photo; anything else is shown as the silhouette.
function photoOf(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('https://') ? value : null;
}

function isTeamReview(entry: unknown): entry is HajjTeamReview {
  const record = asRecord(entry);
  return typeof record?.quote === 'string' && typeof record?.author === 'string';
}

// The people and the reviews have no defaults: nothing is made up for an organization.
function readTeam(raw: unknown): HajjSeasonContent['team'] {
  const record = asRecord(raw);
  return {
    guides: listOf(record?.guides, isTeamGuide, []).map((guide) => ({
      ...guide,
      photo: photoOf(guide.photo),
    })),
    reviews: listOf(record?.reviews, isTeamReview, []),
  };
}

function isDay(entry: unknown): entry is HajjDayContent {
  const record = asRecord(entry);
  return typeof record?.place === 'string' && typeof record?.text === 'string';
}

// A season without its own days keeps the six default days (null).
function readDays(raw: unknown): HajjDayContent[] | null {
  const days = Array.isArray(raw) ? raw.filter(isDay) : [];
  return days.length > 0 ? days.map(({ place, text }) => ({ place, text })) : null;
}

function isCustomQuestion(entry: unknown): entry is HajjCustomQuestion {
  const record = asRecord(entry);
  return (
    typeof record?.id === 'string' &&
    typeof record?.label === 'string' &&
    (record?.kind === 'text' || record?.kind === 'yes_no')
  );
}

function readCustomQuestions(raw: unknown): HajjCustomQuestion[] {
  const questions = Array.isArray(raw) ? raw.filter(isCustomQuestion) : [];
  return questions.map(({ id, label, kind, required }) => ({
    id,
    label,
    kind,
    required: required === true,
  }));
}

function isText(entry: unknown): entry is string {
  return typeof entry === 'string' && entry.trim().length > 0;
}

/** Stored overrides on top of the code defaults, field by field; invalid fields fall back. */
export function mergeSeasonContent(
  rawContent: unknown,
  defaults: HajjSeasonContent = DEFAULT_SEASON_CONTENT,
): HajjSeasonContent {
  const raw = asRecord(rawContent) ?? {};
  return {
    heroTitle: textOr(raw.hero_title, defaults.heroTitle),
    heroIntro: textOr(raw.hero_intro, defaults.heroIntro),
    heroBody: textOr(raw.hero_body, defaults.heroBody),
    trust: mergeTrust(raw.trust, defaults.trust),
    price: mergePrice(raw.price, defaults.price),
    phases: listOf(raw.phases, isText, defaults.phases),
    guideTitle: textOr(raw.guide_title, defaults.guideTitle),
    guideIntro: textOr(raw.guide_intro, defaults.guideIntro),
    faq: listOf(normalizeFaq(raw.faq), isFaqItem, defaults.faq),
    ritualGuideUrl: typeof raw.ritual_guide_url === 'string' ? raw.ritual_guide_url : null,
    team: readTeam(raw.team),
    days: readDays(raw.days),
    customQuestions: readCustomQuestions(raw.custom_questions),
  };
}

function fill(text: string, variables: SeasonTextVariables): string {
  return interpolateText(text, variables);
}

function fillCta(cta: HajjStepCta | null, variables: SeasonTextVariables): HajjStepCta | null {
  return cta ? { ...cta, label: fill(cta.label, variables) } : null;
}

export function interpolateContent(
  content: HajjSeasonContent,
  variables: SeasonTextVariables,
): HajjSeasonContent {
  return {
    ...content,
    heroTitle: fill(content.heroTitle, variables),
    heroIntro: fill(content.heroIntro, variables),
    heroBody: fill(content.heroBody, variables),
    trust: {
      title: fill(content.trust.title, variables),
      intro: fill(content.trust.intro, variables),
      items: content.trust.items.map((item) => ({
        title: fill(item.title, variables),
        subtitle: item.subtitle === null ? null : fill(item.subtitle, variables),
        text: fill(item.text, variables),
      })),
    },
    price: {
      title: fill(content.price.title, variables),
      text: fill(content.price.text, variables),
    },
    phases: content.phases.map((phase) => fill(phase, variables)),
    guideTitle: fill(content.guideTitle, variables),
    guideIntro: fill(content.guideIntro, variables),
    faq: content.faq.map((item) => ({
      question: fill(item.question, variables),
      answer: fill(item.answer, variables),
    })),
  };
}

function fillStep(
  template: Omit<HajjStep, 'number'>,
  number: number,
  variables: SeasonTextVariables,
) {
  return {
    ...template,
    number,
    title: fill(template.title, variables),
    intro: fill(template.intro, variables),
    how: template.how.map((line) => fill(line, variables)),
    needs: template.needs.map((need) => ({ term: need.term, text: fill(need.text, variables) })),
    nusukRequirements: template.nusukRequirements.map((line) => fill(line, variables)),
    notes: template.notes.map((line) => fill(line, variables)),
    cta: fillCta(template.cta, variables),
  };
}

/**
 * The 11 default steps, numbered and with every placeholder filled in. `templates` are the
 * steps in the visitor's language (defaultStepTemplates); Dutch without it.
 */
export function resolveDefaultSteps(
  variables: SeasonTextVariables,
  overrides: Record<string, HajjStepCopy> = {},
  templates: Array<Omit<HajjStep, 'number'>> = DEFAULT_STEP_TEMPLATES,
): HajjStep[] {
  return templates.map((template, index) =>
    fillStep({ ...template, ...overrides[template.key] }, index + 1, variables),
  );
}

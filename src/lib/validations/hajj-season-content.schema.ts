import { z } from 'zod';

import type { Translate } from '@/lib/i18n/translate';

// The organiser's own guides, reviews, days and questions of a Hajj season. They are stored in
// `hajj_seasons.content` (see hajj-season-content-merge.ts); an empty list means "none" for the guides,
// reviews and questions and "the six default days" for the days.

export const HAJJ_CONTENT_LIMITS = {
  guides: 12,
  reviews: 20,
  days: 20,
  questions: 10,
  short: 100,
  question: 200,
  long: 500,
  url: 2000,
} as const;

const QUESTION_ID_PATTERN = /^[a-z0-9_]{1,40}$/;

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

interface Builders {
  translate: Translate;
  text: (max: number) => z.ZodString;
  requiredText: (max: number) => z.ZodString;
  countMessage: (max: number) => string;
}

function buildersOf(translate: Translate): Builders {
  const required = translate('contentRequired');
  const text = (max: number) =>
    z.string({ message: required }).trim().max(max, translate('contentTooLong', { max }));
  return {
    translate,
    text,
    requiredText: (max) => text(max).min(1, required),
    countMessage: (max) => translate('contentCount', { max }),
  };
}

function guideList({ translate, text, requiredText, countMessage }: Builders) {
  const photo = z
    .string({ message: translate('https') })
    .trim()
    .max(HAJJ_CONTENT_LIMITS.url, translate('https'))
    .refine((value) => value === '' || isHttpsUrl(value), { message: translate('https') });
  return z
    .array(
      z.strictObject({
        name: requiredText(HAJJ_CONTENT_LIMITS.short),
        role: requiredText(HAJJ_CONTENT_LIMITS.short),
        text: text(HAJJ_CONTENT_LIMITS.long),
        languages: text(HAJJ_CONTENT_LIMITS.short),
        photo,
      }),
    )
    .max(HAJJ_CONTENT_LIMITS.guides, countMessage(HAJJ_CONTENT_LIMITS.guides));
}

function reviewList({ requiredText, countMessage }: Builders) {
  return z
    .array(
      z.strictObject({
        quote: requiredText(HAJJ_CONTENT_LIMITS.long),
        author: requiredText(HAJJ_CONTENT_LIMITS.short),
      }),
    )
    .max(HAJJ_CONTENT_LIMITS.reviews, countMessage(HAJJ_CONTENT_LIMITS.reviews));
}

function dayList({ requiredText, countMessage }: Builders) {
  return z
    .array(
      z.strictObject({
        place: requiredText(HAJJ_CONTENT_LIMITS.short),
        text: requiredText(HAJJ_CONTENT_LIMITS.long),
      }),
    )
    .max(HAJJ_CONTENT_LIMITS.days, countMessage(HAJJ_CONTENT_LIMITS.days));
}

function questionList({ translate, requiredText, countMessage }: Builders) {
  const invalid = translate('contentInvalid');
  return z
    .array(
      z.strictObject({
        id: z.string().regex(QUESTION_ID_PATTERN, invalid),
        label: requiredText(HAJJ_CONTENT_LIMITS.question),
        kind: z.enum(['text', 'yes_no']),
        required: z.boolean(),
      }),
    )
    .max(HAJJ_CONTENT_LIMITS.questions, countMessage(HAJJ_CONTENT_LIMITS.questions))
    .refine((questions) => new Set(questions.map((item) => item.id)).size === questions.length, {
      message: invalid,
    });
}

export function createHajjSeasonContentSchema(translate: Translate) {
  const builders = buildersOf(translate);
  return z.strictObject({
    guides: guideList(builders),
    reviews: reviewList(builders),
    days: dayList(builders),
    questions: questionList(builders),
  });
}

export type HajjSeasonContentInput = z.output<ReturnType<typeof createHajjSeasonContentSchema>>;

export const EMPTY_HAJJ_SEASON_CONTENT: HajjSeasonContentInput = {
  guides: [],
  reviews: [],
  days: [],
  questions: [],
};

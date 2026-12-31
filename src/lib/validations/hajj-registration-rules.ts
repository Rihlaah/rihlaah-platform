import { type HajjPhotoField, unsentPhotosOf } from '@/lib/hajj-photo/unsent-photos';
import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';

import {
  createHajjOrganizerRegistrationSchema,
  createHajjRegistrationSchema,
  type HajjOrganizerRegistrationInput,
  type HajjRegistrationInput,
} from './hajj-registration.schema';
import { featureAnswerIssues, type FeatureAnswers } from './hajj-registration-feature-rules';

import type { Translate } from '@/lib/i18n/translate';
import type { HajjCustomQuestion, HajjDocumentRequirement } from '@/lib/types/hajj';
import type { HajjSeasonFeatures } from '@/lib/types/hajj-season-features';
import type { z } from 'zod';

// Card #683: the rules of a Hajj registration that depend on the season: how many co-travellers
// may come along and which of the main booker's documents are asked. They return plain issues
// (field + Dutch message), so the form shows them next to a field and the public route answers
// `422 {fields}` with the very same texts.

export interface HajjRegistrationRules {
  maxPersons: number;
  passportCopyRequirement: HajjDocumentRequirement;
  photoRequirement: HajjDocumentRequirement;
  /** Card #763: the optional features of the season; off when absent. */
  features?: HajjSeasonFeatures;
  /** The organiser's own questions of the season; none when absent. */
  customQuestions?: HajjCustomQuestion[];
}

export interface HajjFieldIssue {
  path: string;
  message: string;
}

export type HajjRuleFields = Pick<
  HajjRegistrationInput,
  'companion_count' | 'passport_path' | 'photo_path' | 'photos_failed'
> &
  FeatureAnswers;

/** The main booker counts too: a season of max_persons leaves max_persons - 1 co-travellers. */
export function maxCompanionsOf(rules: Pick<HajjRegistrationRules, 'maxPersons'>): number {
  return Math.max(rules.maxPersons - 1, 0);
}

function companionIssues(
  count: number,
  rules: HajjRegistrationRules,
  translate: Translate,
): HajjFieldIssue[] {
  const maximum = maxCompanionsOf(rules);
  if (count <= maximum) {
    return [];
  }
  const message =
    maximum === 0 ? translate('companionNone') : translate('companionMaximum', { maximum });
  return [{ path: 'companion_count', message }];
}

function documentIssue(input: {
  requirement: HajjDocumentRequirement;
  path: string | null | undefined;
  field: 'passport_path' | 'photo_path';
  missingMessage: string;
  hiddenMessage: string;
  // The upload of this photo failed for a technical reason.
  isUnsent: boolean;
}): HajjFieldIssue[] {
  if (input.requirement === 'required' && !input.path && !input.isUnsent) {
    return [{ path: input.field, message: input.missingMessage }];
  }
  if (input.requirement === 'hidden' && input.path) {
    return [{ path: input.field, message: input.hiddenMessage }];
  }
  return [];
}

/** The required photos a registration comes without because their upload failed. */
export function waivedPhotosOf(
  input: HajjRuleFields,
  rules: Pick<HajjRegistrationRules, 'photoRequirement' | 'passportCopyRequirement'>,
): HajjPhotoField[] {
  const requirements = {
    photo_path: rules.photoRequirement,
    passport_path: rules.passportCopyRequirement,
  };
  return unsentPhotosOf(input).filter((field) => requirements[field] === 'required');
}

/** Every season rule of a registration. */
export function registrationRuleIssues(
  input: HajjRuleFields,
  rules: HajjRegistrationRules,
  translate: Translate,
): HajjFieldIssue[] {
  const hiddenMessage = translate('documentNotAsked');
  const unsent = unsentPhotosOf(input);
  return [
    ...companionIssues(input.companion_count, rules, translate),
    ...featureAnswerIssues(
      input,
      { features: rules.features ?? NO_HAJJ_FEATURES, customQuestions: rules.customQuestions },
      translate,
    ),
    ...documentIssue({
      requirement: rules.photoRequirement,
      path: input.photo_path,
      field: 'photo_path',
      isUnsent: unsent.includes('photo_path'),
      missingMessage: translate('photoMissing'),
      hiddenMessage,
    }),
    ...documentIssue({
      requirement: rules.passportCopyRequirement,
      path: input.passport_path,
      field: 'passport_path',
      isUnsent: unsent.includes('passport_path'),
      missingMessage: translate('passportMissing'),
      hiddenMessage,
    }),
  ];
}

/** The zod issues of a failed parse as dotted paths. */
export function zodIssuesToFieldIssues(error: z.ZodError): HajjFieldIssue[] {
  return error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
}

/** First message per path, for showing next to the fields. */
export function toFieldErrors(issues: readonly HajjFieldIssue[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    errors[issue.path] ??= issue.message;
  }
  return errors;
}

export type HajjRegistrationParseResult<Input = HajjRegistrationInput> =
  { success: true; data: Input } | { success: false; issues: HajjFieldIssue[] };

/** The whole payload: field shapes first, then the season rules. */
function withSeasonRules<Input extends HajjRuleFields>(
  parsed: z.ZodSafeParseResult<Input>,
  rules: HajjRegistrationRules,
  translate: Translate,
): HajjRegistrationParseResult<Input> {
  if (!parsed.success) {
    return { success: false, issues: zodIssuesToFieldIssues(parsed.error) };
  }
  const issues = registrationRuleIssues(parsed.data, rules, translate);
  return issues.length ? { success: false, issues } : { success: true, data: parsed.data };
}

/** What a visitor sends. */
export function parseHajjRegistration(
  body: unknown,
  rules: HajjRegistrationRules,
  translate: Translate,
): HajjRegistrationParseResult {
  return withSeasonRules(createHajjRegistrationSchema(translate).safeParse(body), rules, translate);
}

/** Card #860: what the organiser moves to the registrations; the passport number may be null. */
export function parseHajjOrganizerRegistration(
  body: unknown,
  rules: HajjRegistrationRules,
  translate: Translate,
): HajjRegistrationParseResult<HajjOrganizerRegistrationInput> {
  return withSeasonRules(
    createHajjOrganizerRegistrationSchema(translate).safeParse(body),
    rules,
    translate,
  );
}

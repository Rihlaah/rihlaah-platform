import { type HajjRegistrationInput, hajjRegistrationSchema } from './hajj-registration.schema';

import type { HajjDocumentRequirement } from '@/lib/types/hajj';
import type { z } from 'zod';

// Card #683: the rules of a Hajj registration that depend on the season: how many co-travellers
// may come along and which of the main booker's documents are asked. They return plain issues
// (field + Dutch message), so the form shows them next to a field and the public route answers
// `422 {fields}` with the very same texts.

export interface HajjRegistrationRules {
  maxPersons: number;
  passportCopyRequirement: HajjDocumentRequirement;
  photoRequirement: HajjDocumentRequirement;
}

export interface HajjFieldIssue {
  path: string;
  message: string;
}

export type HajjRuleFields = Pick<
  HajjRegistrationInput,
  'companion_count' | 'passport_path' | 'photo_path'
>;

/** The main booker counts too: a season of max_persons leaves max_persons - 1 co-travellers. */
export function maxCompanionsOf(rules: Pick<HajjRegistrationRules, 'maxPersons'>): number {
  return Math.max(rules.maxPersons - 1, 0);
}

function companionIssues(count: number, rules: HajjRegistrationRules): HajjFieldIssue[] {
  const maximum = maxCompanionsOf(rules);
  if (count <= maximum) {
    return [];
  }
  const message =
    maximum === 0
      ? 'Voor dit seizoen meldt u alleen uzelf aan.'
      : `U kunt met maximaal ${maximum} medereizigers aanmelden.`;
  return [{ path: 'companion_count', message }];
}

function documentIssue(input: {
  requirement: HajjDocumentRequirement;
  path: string | null | undefined;
  field: 'passport_path' | 'photo_path';
  missingMessage: string;
}): HajjFieldIssue[] {
  if (input.requirement === 'required' && !input.path) {
    return [{ path: input.field, message: input.missingMessage }];
  }
  if (input.requirement === 'hidden' && input.path) {
    return [{ path: input.field, message: 'Dit document wordt niet gevraagd.' }];
  }
  return [];
}

/** Every season rule of a registration. */
export function registrationRuleIssues(
  input: HajjRuleFields,
  rules: HajjRegistrationRules,
): HajjFieldIssue[] {
  return [
    ...companionIssues(input.companion_count, rules),
    ...documentIssue({
      requirement: rules.photoRequirement,
      path: input.photo_path,
      field: 'photo_path',
      missingMessage: 'Voeg uw pasfoto toe.',
    }),
    ...documentIssue({
      requirement: rules.passportCopyRequirement,
      path: input.passport_path,
      field: 'passport_path',
      missingMessage: 'Voeg de foto van uw paspoort toe.',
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

export type HajjRegistrationParseResult =
  { success: true; data: HajjRegistrationInput } | { success: false; issues: HajjFieldIssue[] };

/** The whole payload: field shapes first, then the season rules. */
export function parseHajjRegistration(
  body: unknown,
  rules: HajjRegistrationRules,
): HajjRegistrationParseResult {
  const parsed = hajjRegistrationSchema.safeParse(body);
  if (!parsed.success) {
    return { success: false, issues: zodIssuesToFieldIssues(parsed.error) };
  }
  const issues = registrationRuleIssues(parsed.data, rules);
  return issues.length ? { success: false, issues } : { success: true, data: parsed.data };
}

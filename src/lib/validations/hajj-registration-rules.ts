import { z } from 'zod';

import {
  HAJJ_EMAIL_MESSAGE,
  HAJJ_PHONE_MESSAGE,
  type HajjPersonInput,
  type HajjRegistrationInput,
  hajjRegistrationSchema,
} from './hajj-registration.schema';

import type { HajjDocumentRequirement } from '@/lib/types/hajj';

// Card #683: the rules of a Hajj registration that depend on the season or on more than one person.
// They return plain issues (dotted path + Dutch message), so the wizard can show them next to a
// field and the public route can answer `422 {fields}` with the very same texts.

export interface HajjRegistrationRules {
  maxPersons: number;
  passportCopyRequirement: HajjDocumentRequirement;
  photoRequirement: HajjDocumentRequirement;
}

export interface HajjFieldIssue {
  path: string;
  message: string;
}

type PersonFields = Pick<
  HajjPersonInput,
  | 'person_type'
  | 'first_name'
  | 'email'
  | 'phone'
  | 'nusuk_account_email'
  | 'passport_path'
  | 'photo_path'
>;

const PHONE_PATTERN = /^\+?[0-9][0-9\s()-]{5,19}$/;
const emailFormat = z.string().email();

function isEmail(value: string | null | undefined): boolean {
  return !!value && emailFormat.safeParse(value.trim()).success;
}

/** "Fatima" or "reiziger 2" when no first name is filled in yet. */
export function personLabel(person: { first_name?: string | null }, index: number): string {
  const name = person.first_name?.trim();
  return name ? name : `reiziger ${index + 1}`;
}

function adultContactIssues(person: PersonFields, prefix: string): HajjFieldIssue[] {
  if (person.person_type !== 'adult') {
    return [];
  }
  const issues: HajjFieldIssue[] = [];
  if (!isEmail(person.email)) {
    issues.push({ path: `${prefix}.email`, message: HAJJ_EMAIL_MESSAGE });
  }
  if (!person.phone || !PHONE_PATTERN.test(person.phone.trim())) {
    issues.push({ path: `${prefix}.phone`, message: HAJJ_PHONE_MESSAGE });
  }
  if (!isEmail(person.nusuk_account_email)) {
    issues.push({
      path: `${prefix}.nusuk_account_email`,
      message: 'Vul het e-mailadres van het Nusuk-account in.',
    });
  }
  return issues;
}

function documentIssue(input: {
  requirement: HajjDocumentRequirement;
  path: string | null | undefined;
  fieldPath: string;
  missingMessage: string;
}): HajjFieldIssue | null {
  if (input.requirement === 'required' && !input.path) {
    return { path: input.fieldPath, message: input.missingMessage };
  }
  if (input.requirement === 'hidden' && input.path) {
    return { path: input.fieldPath, message: 'Dit document wordt niet gevraagd.' };
  }
  return null;
}

function documentIssues(
  person: PersonFields,
  index: number,
  rules: HajjRegistrationRules,
): HajjFieldIssue[] {
  const label = personLabel(person, index);
  const issues = [
    documentIssue({
      requirement: rules.passportCopyRequirement,
      path: person.passport_path,
      fieldPath: `persons.${index}.passport_path`,
      missingMessage: `Voeg de foto van het paspoort van ${label} toe.`,
    }),
    documentIssue({
      requirement: rules.photoRequirement,
      path: person.photo_path,
      fieldPath: `persons.${index}.photo_path`,
      missingMessage: `Voeg de pasfoto van ${label} toe.`,
    }),
  ];
  return issues.filter((issue): issue is HajjFieldIssue => issue !== null);
}

/** The rules of one person: adult contact details and the documents the season asks for. */
export function personRuleIssues(
  person: PersonFields,
  index: number,
  rules: HajjRegistrationRules,
): HajjFieldIssue[] {
  return [
    ...adultContactIssues(person, `persons.${index}`),
    ...documentIssues(person, index, rules),
  ];
}

function compositionIssues(
  persons: HajjRegistrationInput['persons'],
  rules: HajjRegistrationRules,
): HajjFieldIssue[] {
  const issues: HajjFieldIssue[] = [];
  if (persons.length > rules.maxPersons) {
    issues.push({
      path: 'persons',
      message: `U kunt met maximaal ${rules.maxPersons} personen aanmelden.`,
    });
  }
  if (!persons.some((person) => person.person_type === 'adult')) {
    issues.push({ path: 'persons', message: 'Meld minimaal één volwassene aan.' });
  }
  const mainApplicants = persons.filter((person) => person.is_main_applicant);
  if (mainApplicants.length !== 1 || mainApplicants[0].person_type !== 'adult') {
    issues.push({ path: 'persons', message: 'De hoofdaanmelder moet een volwassene zijn.' });
  }
  const keys = new Set(persons.map((person) => person.person_key));
  if (keys.size !== persons.length) {
    issues.push({ path: 'persons', message: 'De reizigers zijn niet goed doorgegeven.' });
  }
  return issues;
}

function duplicateIssues(
  persons: HajjRegistrationInput['persons'],
  pick: (person: HajjPersonInput) => string | null | undefined,
  field: { name: string; message: string },
): HajjFieldIssue[] {
  const seen = new Set<string>();
  const issues: HajjFieldIssue[] = [];
  persons.forEach((person, index) => {
    const value = pick(person)?.trim().toLowerCase();
    if (!value) {
      return;
    }
    if (seen.has(value)) {
      issues.push({ path: `persons.${index}.${field.name}`, message: field.message });
    }
    seen.add(value);
  });
  return issues;
}

/** Every season- and family-level rule of a complete registration. */
export function registrationRuleIssues(
  input: HajjRegistrationInput,
  rules: HajjRegistrationRules,
): HajjFieldIssue[] {
  return [
    ...compositionIssues(input.persons, rules),
    ...input.persons.flatMap((person, index) => personRuleIssues(person, index, rules)),
    ...duplicateIssues(input.persons, (person) => person.passport_number, {
      name: 'passport_number',
      message: 'Dit paspoortnummer is al ingevuld bij een andere reiziger.',
    }),
    ...duplicateIssues(input.persons, (person) => person.nusuk_account_email, {
      name: 'nusuk_account_email',
      message: 'Iedere volwassene heeft een eigen Nusuk-account met een eigen e-mailadres nodig.',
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

/** The whole payload: field shapes first, then the season and family rules. */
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

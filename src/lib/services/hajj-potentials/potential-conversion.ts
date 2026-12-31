import { isOwnDraftDocumentPath } from '@/lib/services/hajj-registration/draft-paths';
import { toE164OrOriginal } from '@/lib/utils/phone';
import { DUTCH_VALIDATION } from '@/lib/validations/hajj-registration-dutch';
import {
  type HajjRegistrationRules,
  parseHajjOrganizerRegistration,
} from '@/lib/validations/hajj-registration-rules';

import { isFilled } from './potential-fields';

import type { HajjPotentialFields } from './potential-types';
import type { HajjSeasonFeatures } from '@/lib/types/hajj-season-features';
import type { HajjOrganizerRegistrationInput } from '@/lib/validations/hajj-registration.schema';

// Card #860: a potential turned into the body of a registration. It is checked with the rules of
// the public form, except that both photos and the passport number are optional (the organiser can
// add them later, and so can the customer on the personal link).

export interface PotentialToConvert {
  fields: HajjPotentialFields;
  draftId: string | null;
  photoPath: string | null;
  passportPath: string | null;
}

export type PotentialParseResult =
  { success: true; data: HajjOrganizerRegistrationInput } | { success: false; fields: string[] };

const OTHER_FIELDS = ['contact_relation', 'contact_first_name', 'contact_last_name'] as const;

const QUESTION_FIELDS = [
  ['nusuk_status', 'nusuk'],
  ['wheelchair', 'wheelchair'],
  ['nationality', 'nationality'],
  ['passport_expiry_date', 'valid_until'],
  ['call_me', 'call_me'],
] as const;

/** The fields whose season feature is off now. */
function switchedOff(fields: HajjPotentialFields, features: HajjSeasonFeatures): string[] {
  const questions = QUESTION_FIELDS.filter(
    ([, question]) => !features.questions.includes(question),
  ).map(([field]) => field);
  const forOther = features.other && fields.registered_for === 'other';
  return [
    ...questions,
    ...(features.other ? [] : ['registered_for']),
    ...(forOther ? [] : OTHER_FIELDS),
    ...(features.updates ? [] : ['news_mail', 'news_wa']),
  ];
}

function knownAnswers(fields: HajjPotentialFields, rules: HajjRegistrationRules) {
  const known = new Set((rules.customQuestions ?? []).map((question) => question.id));
  const answers = Object.entries(fields.custom_answers ?? {}).filter(
    ([id, answer]) => known.has(id) && isFilled(answer),
  );
  return answers.length ? Object.fromEntries(answers) : undefined;
}

function answersOf(fields: HajjPotentialFields, rules: HajjRegistrationRules) {
  const off = new Set(switchedOff(fields, rules.features!));
  const kept = Object.entries(fields).filter(([name, value]) => !off.has(name) && isFilled(value));
  return { ...Object.fromEntries(kept), custom_answers: knownAnswers(fields, rules) };
}

function photosOf(potential: PotentialToConvert, rules: HajjRegistrationRules) {
  const own = (path: string | null, kind: 'passport' | 'pasfoto') =>
    path && potential.draftId && isOwnDraftDocumentPath(path, potential.draftId, kind)
      ? path
      : undefined;
  return {
    photo_path:
      rules.photoRequirement === 'hidden' ? undefined : own(potential.photoPath, 'pasfoto'),
    passport_path:
      rules.passportCopyRequirement === 'hidden'
        ? undefined
        : own(potential.passportPath, 'passport'),
  };
}

function bodyOf(potential: PotentialToConvert, rules: HajjRegistrationRules) {
  const { fields } = potential;
  const phone = typeof fields.phone === 'string' ? toE164OrOriginal(fields.phone) : undefined;
  return {
    companion_count: 0,
    passport_number: null,
    ...answersOf(fields, rules),
    ...(phone ? { phone } : {}),
    // The organiser asks for it together with the customer, as when adding by hand.
    consent: true,
    ...photosOf(potential, rules),
  };
}

function optionalPhotos(rules: HajjRegistrationRules): HajjRegistrationRules {
  const optional = (requirement: HajjRegistrationRules['photoRequirement']) =>
    requirement === 'hidden' ? 'hidden' : 'optional';
  return {
    ...rules,
    photoRequirement: optional(rules.photoRequirement),
    passportCopyRequirement: optional(rules.passportCopyRequirement),
  };
}

export function parsePotentialRegistration(
  potential: PotentialToConvert,
  rules: HajjRegistrationRules & { features: HajjSeasonFeatures },
): PotentialParseResult {
  const relaxed = optionalPhotos(rules);
  const parsed = parseHajjOrganizerRegistration(
    bodyOf(potential, relaxed),
    relaxed,
    DUTCH_VALIDATION,
  );
  if (parsed.success) {
    return parsed;
  }
  return { success: false, fields: [...new Set(parsed.issues.map((issue) => issue.path))] };
}

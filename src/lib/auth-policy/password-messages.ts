// Dutch copy for the password rule (card #587 M1). Same texts as the mobile app
// (`password_problem_message.dart`). Same file in platform and admin.

import {
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_CODE_POINTS,
  type PasswordProblem,
} from './password-policy';

/** The four checks the form evaluates locally, in checklist order. */
export const LOCAL_PASSWORD_PROBLEMS: readonly PasswordProblem[] = [
  'too_short',
  'too_long',
  'contains_personal_info',
  'too_guessable',
];

const PROBLEM_MESSAGES: Record<PasswordProblem, string> = {
  too_short: `Minimaal ${MIN_PASSWORD_CODE_POINTS} tekens.`,
  too_long: `Maximaal ${MAX_PASSWORD_BYTES} bytes (gebruik een korter wachtwoord).`,
  contains_personal_info: 'Gebruik niet je naam, e-mailadres of de naam van je organisatie.',
  too_guessable:
    'Dit wachtwoord is te makkelijk te raden. Gebruik bijvoorbeeld een zin van een paar woorden.',
  leaked: 'Dit wachtwoord komt voor in een bekend datalek. Kies een ander wachtwoord.',
};

const REQUIREMENT_LABELS: Record<PasswordProblem, string> = {
  too_short: `Minimaal ${MIN_PASSWORD_CODE_POINTS} tekens`,
  too_long: `Maximaal ${MAX_PASSWORD_BYTES} bytes`,
  contains_personal_info: 'Zonder je naam, e-mailadres of organisatienaam',
  too_guessable: 'Niet makkelijk te raden',
  leaked: 'Niet voorgekomen in een datalek',
};

/** Shown when the server calls the password weak but names no problem. */
export const WEAK_PASSWORD_FALLBACK_MESSAGE =
  'Dit wachtwoord is niet sterk genoeg. Kies een ander wachtwoord.';

export const PASSWORD_MISMATCH_MESSAGE = 'De wachtwoorden komen niet overeen.';

export function passwordProblemMessage(problem: PasswordProblem): string {
  return PROBLEM_MESSAGES[problem];
}

export function passwordRequirementLabel(problem: PasswordProblem): string {
  return REQUIREMENT_LABELS[problem];
}

const STRENGTH_LABELS = ['Zwak', 'Zwak', 'Matig', 'Goed', 'Sterk'];

/** A short word for the strength meter, for a zxcvbn score of 0 to 4. */
export function passwordStrengthLabel(score: number): string {
  const index = Math.min(Math.max(score, 0), STRENGTH_LABELS.length - 1);
  return STRENGTH_LABELS[index];
}

const KNOWN_PROBLEMS = new Set<string>(Object.keys(PROBLEM_MESSAGES));

/** Keeps only the problem codes this client knows (an older client meets newer servers). */
export function parseServerProblems(raw: unknown): PasswordProblem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is PasswordProblem => KNOWN_PROBLEMS.has(String(item)));
}

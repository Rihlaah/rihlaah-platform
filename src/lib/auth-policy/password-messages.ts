// Dutch copy for the password rule (card #686, CONTRACT.md 1). Same texts as the
// mobile app. Same file in platform and admin.

import { MAX_PASSWORD_BYTES, type PasswordProblem } from './password-policy';

export const PASSWORD_CHECKLIST_TITLE = 'Je wachtwoord moet bevatten:';

/** The checks shown as a checklist, in order. `too_long` only shows up when it fails. */
export const CHECKLIST_PASSWORD_PROBLEMS: readonly PasswordProblem[] = [
  'too_short',
  'missing_uppercase',
  'missing_lowercase',
  'missing_digit',
  'missing_symbol',
];

const REQUIREMENT_LABELS: Record<PasswordProblem, string> = {
  too_short: 'Minimaal 8 tekens',
  too_long: `Het wachtwoord is te lang (maximaal ${MAX_PASSWORD_BYTES} bytes).`,
  missing_uppercase: 'Een hoofdletter',
  missing_lowercase: 'Een kleine letter',
  missing_digit: 'Een cijfer',
  missing_symbol: 'Een symbool (bijvoorbeeld ! ? # @)',
  leaked: 'Dit wachtwoord komt voor in een bekend datalek. Kies een ander wachtwoord.',
};

/** Shown when the server calls the password weak but names no problem. */
export const WEAK_PASSWORD_FALLBACK_MESSAGE =
  'Dit wachtwoord voldoet niet aan de eisen. Kies een ander wachtwoord.';

export const PASSWORD_MISMATCH_MESSAGE = 'De wachtwoorden komen niet overeen.';

export function passwordProblemMessage(problem: PasswordProblem): string {
  return REQUIREMENT_LABELS[problem];
}

export function passwordRequirementLabel(problem: PasswordProblem): string {
  return REQUIREMENT_LABELS[problem];
}

const KNOWN_PROBLEMS = new Set<string>(Object.keys(REQUIREMENT_LABELS));

/** Keeps only the problem codes this client knows (an older client meets newer servers). */
export function parseServerProblems(raw: unknown): PasswordProblem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is PasswordProblem => KNOWN_PROBLEMS.has(String(item)));
}

const STRENGTH_LABELS = ['Zwak', 'Zwak', 'Matig', 'Goed', 'Sterk'];

/** A short word for the strength meter (advice only), for a zxcvbn score of 0 to 4. */
export function passwordStrengthLabel(score: number): string {
  const index = Math.min(Math.max(score, 0), STRENGTH_LABELS.length - 1);
  return STRENGTH_LABELS[index];
}

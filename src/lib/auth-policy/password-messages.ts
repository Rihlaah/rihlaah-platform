// Copy keys for the password rule (card #686, CONTRACT.md 1). Same texts as the
// mobile app. Card #703: the text lives in the catalog (namespace `auth`, group
// `passwordPolicy`); this file names the keys and parses server answers.

import { dutchText } from '@/lib/i18n/dutch-text';

import { MAX_PASSWORD_BYTES, type PasswordProblem } from './password-policy';

/** The checks shown as a checklist, in order. `too_long` only shows up when it fails. */
export const CHECKLIST_PASSWORD_PROBLEMS: readonly PasswordProblem[] = [
  'too_short',
  'missing_uppercase',
  'missing_lowercase',
  'missing_digit',
  'missing_symbol',
];

const PROBLEM_KEYS: Record<PasswordProblem, string> = {
  too_short: 'passwordPolicy.problems.tooShort',
  too_long: 'passwordPolicy.problems.tooLong',
  missing_uppercase: 'passwordPolicy.problems.missingUppercase',
  missing_lowercase: 'passwordPolicy.problems.missingLowercase',
  missing_digit: 'passwordPolicy.problems.missingDigit',
  missing_symbol: 'passwordPolicy.problems.missingSymbol',
  leaked: 'passwordPolicy.problems.leaked',
};

/** Shown when the server calls the password weak but names no problem. */
export const WEAK_PASSWORD_FALLBACK_KEY = 'flowErrors.weakPassword';

/** Catalog key (namespace `auth`) of the line for a problem of the rule. */
export function passwordProblemKey(problem: PasswordProblem): string {
  return PROBLEM_KEYS[problem];
}

/** The values the line of a problem needs (only `too_long` names a number). */
export function passwordProblemValues(problem: PasswordProblem): { max: number } | undefined {
  return problem === 'too_long' ? { max: MAX_PASSWORD_BYTES } : undefined;
}

/** The Dutch line for a problem (for callers without a language). */
export function passwordProblemMessage(problem: PasswordProblem): string {
  return dutchText('auth')(PROBLEM_KEYS[problem], passwordProblemValues(problem));
}

const KNOWN_PROBLEMS = new Set<string>(Object.keys(PROBLEM_KEYS));

/** Keeps only the problem codes this client knows (an older client meets newer servers). */
export function parseServerProblems(raw: unknown): PasswordProblem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is PasswordProblem => KNOWN_PROBLEMS.has(String(item)));
}

const STRENGTH_KEYS = [
  'passwordPolicy.strength.weak',
  'passwordPolicy.strength.weak',
  'passwordPolicy.strength.fair',
  'passwordPolicy.strength.good',
  'passwordPolicy.strength.strong',
];

/** Catalog key of the word for the strength meter (advice only), for a zxcvbn score of 0 to 4. */
export function passwordStrengthKey(score: number): string {
  const index = Math.min(Math.max(score, 0), STRENGTH_KEYS.length - 1);
  return STRENGTH_KEYS[index];
}

/** The Dutch word for the strength meter (for callers without a language). */
export function passwordStrengthLabel(score: number): string {
  return dutchText('auth')(passwordStrengthKey(score));
}

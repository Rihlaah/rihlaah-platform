// The password rule (card #587 M1, CONTRACT.md 11.1), port of the backend's
// `_shared/auth/password-policy.ts`. The backend decides; this copy only gives
// early feedback. Platform and admin keep this file byte for byte identical.
//
//   1. too_short              fewer than 12 Unicode code points
//   2. too_long               more than 72 bytes in UTF-8 (bcrypt limit)
//   3. contains_personal_info the lower-cased password contains a personal token
//   4. too_guessable          zxcvbn score below 3, personal tokens as user inputs
//   5. leaked                 only the server reports this one (HIBP)
//
// The zxcvbn dictionaries are several MB, so nothing here imports them: the
// loader (password-policy-loader.ts) builds the estimator and registers it.

import type { ZxcvbnFactory } from '@zxcvbn-ts/core';

export type PasswordProblem =
  'too_short' | 'too_long' | 'contains_personal_info' | 'too_guessable' | 'leaked';

export interface PasswordContext {
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  organizationNames?: string[];
}

export interface PasswordEvaluation {
  ok: boolean;
  score: number;
  problems: PasswordProblem[];
}

export const MIN_PASSWORD_CODE_POINTS = 12;
export const MAX_PASSWORD_BYTES = 72;
export const MIN_PASSWORD_SCORE = 3;
export const MIN_PERSONAL_TOKEN_CODE_POINTS = 4;
export const FIXED_PERSONAL_TOKENS: readonly string[] = ['rihlaah'];

const TOKEN_SEPARATOR = /[^\p{L}\p{M}\p{N}]+/u;

let estimator: ZxcvbnFactory | null = null;

export function registerStrengthEstimator(factory: ZxcvbnFactory): void {
  estimator = factory;
}

export function isStrengthEstimatorReady(): boolean {
  return estimator !== null;
}

export function codePointLength(value: string): number {
  return Array.from(value).length;
}

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function emailLocalPart(email: string): string {
  const atIndex = email.lastIndexOf('@');
  return atIndex < 0 ? email : email.slice(0, atIndex);
}

function wordsOf(value: string | null | undefined): string[] {
  if (!value) {
    return [];
  }
  return value
    .toLowerCase()
    .split(TOKEN_SEPARATOR)
    .filter((word) => codePointLength(word) >= MIN_PERSONAL_TOKEN_CODE_POINTS);
}

/** The distinct lower-cased personal tokens of a context (always includes `rihlaah`). */
export function personalTokens(context: PasswordContext = {}): string[] {
  const sources = [
    emailLocalPart(context.email ?? ''),
    context.firstName,
    context.lastName,
    ...(context.organizationNames ?? []),
    ...FIXED_PERSONAL_TOKENS,
  ];
  return [...new Set(sources.flatMap(wordsOf))];
}

function containsPersonalToken(password: string, tokens: string[]): boolean {
  const lowered = password.toLowerCase();
  return tokens.some((token) => lowered.includes(token));
}

/** Checks 1 to 3: pure, synchronous, no dictionaries needed. */
export function evaluateBasicProblems(
  password: string,
  context: PasswordContext = {},
): PasswordProblem[] {
  const tokens = personalTokens(context);
  const failures: [PasswordProblem, boolean][] = [
    ['too_short', codePointLength(password) < MIN_PASSWORD_CODE_POINTS],
    ['too_long', utf8ByteLength(password) > MAX_PASSWORD_BYTES],
    ['contains_personal_info', containsPersonalToken(password, tokens)],
  ];
  return failures.filter(([, failed]) => failed).map(([problem]) => problem);
}

/** zxcvbn score 0 to 4 with the personal tokens as user inputs. */
export function passwordScore(password: string, context: PasswordContext = {}): number {
  if (!estimator) {
    throw new Error('The password policy dictionaries are not loaded yet.');
  }
  return estimator.check(password, personalTokens(context)).score;
}

/** Checks 1 to 4 in the backend's order. Call `loadPasswordPolicy()` first. */
export function evaluatePassword(
  password: string,
  context: PasswordContext = {},
): PasswordEvaluation {
  const score = passwordScore(password, context);
  const basic = evaluateBasicProblems(password, context);
  const guessable: PasswordProblem[] = score < MIN_PASSWORD_SCORE ? ['too_guessable'] : [];
  const problems = [...basic, ...guessable];
  return { ok: problems.length === 0, score, problems };
}

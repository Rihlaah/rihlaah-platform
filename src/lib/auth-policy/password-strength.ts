// The zxcvbn strength estimate (card #686 CONTRACT 6): ADVICE for the strength
// meter only. It never decides whether a password is accepted and is kept out
// of `evaluatePassword`. The dictionaries are several MB, so nothing here
// imports them: the loader (password-policy-loader.ts) registers the estimator.

import type { ZxcvbnFactory } from '@zxcvbn-ts/core';

export interface PasswordContext {
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  organizationNames?: string[];
}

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
    .filter((word) => Array.from(word).length >= MIN_PERSONAL_TOKEN_CODE_POINTS);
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

/** zxcvbn score 0 to 4 with the personal tokens as user inputs. Load the estimator first. */
export function passwordScore(password: string, context: PasswordContext = {}): number {
  if (!estimator) {
    throw new Error('The strength estimator is not loaded yet.');
  }
  return estimator.check(password, personalTokens(context)).score;
}

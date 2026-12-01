// Pure state of a "new password" form (card #587 M1): what the strength meter,
// the checklist and the submit button show. No React, so it is unit tested in
// plain Node. Same file in platform and admin.

import { LOCAL_PASSWORD_PROBLEMS } from './password-messages';
import {
  evaluateBasicProblems,
  evaluatePassword,
  type PasswordContext,
  type PasswordProblem,
} from './password-policy';

/** `failed`: the dictionaries could not be loaded; the server still decides. */
export type PolicyLoadStatus = 'loading' | 'ready' | 'failed';

export type ChecklistStatus = 'neutral' | 'pass' | 'fail';

export interface ChecklistItem {
  problem: PasswordProblem;
  status: ChecklistStatus;
}

export interface PasswordFormInput {
  password: string;
  confirmation: string;
  context: PasswordContext;
  policy: PolicyLoadStatus;
}

export interface PasswordFormState {
  /** zxcvbn score 0 to 4, or null while nothing is typed or the dictionaries load. */
  score: number | null;
  checklist: ChecklistItem[];
  matches: boolean;
  valid: boolean;
}

function localProblems(input: PasswordFormInput): {
  problems: PasswordProblem[];
  score: number | null;
} {
  if (input.policy !== 'ready') {
    return { problems: evaluateBasicProblems(input.password, input.context), score: null };
  }
  const evaluation = evaluatePassword(input.password, input.context);
  return { problems: evaluation.problems, score: evaluation.score };
}

function statusOf(problem: PasswordProblem, input: PasswordFormInput, failing: PasswordProblem[]) {
  const unknownYet =
    input.password === '' || (problem === 'too_guessable' && input.policy !== 'ready');
  if (unknownYet) {
    return 'neutral';
  }
  return failing.includes(problem) ? 'fail' : 'pass';
}

export function buildPasswordFormState(input: PasswordFormInput): PasswordFormState {
  const { problems, score } =
    input.password === '' ? { problems: [], score: null } : localProblems(input);
  const matches = input.password !== '' && input.password === input.confirmation;
  const checklist = LOCAL_PASSWORD_PROBLEMS.map((problem) => ({
    problem,
    status: statusOf(problem, input, problems) as ChecklistStatus,
  }));
  const rulePassed = input.password !== '' && problems.length === 0 && input.policy !== 'loading';
  return { score, checklist, matches, valid: rulePassed && matches };
}

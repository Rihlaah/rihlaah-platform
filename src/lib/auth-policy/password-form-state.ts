// Pure state of a "new password" form (card #686): what the checklist and the
// submit button show. No React, so it is unit tested in plain Node. Same file in
// platform and admin.

import { CHECKLIST_PASSWORD_PROBLEMS } from './password-messages';
import { evaluatePassword, type PasswordProblem } from './password-policy';

export type ChecklistStatus = 'neutral' | 'pass' | 'fail';

export interface ChecklistItem {
  problem: PasswordProblem;
  status: ChecklistStatus;
}

export interface PasswordFormInput {
  password: string;
  confirmation: string;
}

export interface PasswordFormState {
  checklist: ChecklistItem[];
  matches: boolean;
  valid: boolean;
}

function statusOf(
  problem: PasswordProblem,
  password: string,
  failing: PasswordProblem[],
): ChecklistStatus {
  if (password === '') {
    return 'neutral';
  }
  return failing.includes(problem) ? 'fail' : 'pass';
}

export function buildPasswordFormState(input: PasswordFormInput): PasswordFormState {
  const { password } = input;
  const { problems } = evaluatePassword(password);
  const shown: PasswordProblem[] = problems.includes('too_long')
    ? [...CHECKLIST_PASSWORD_PROBLEMS, 'too_long']
    : [...CHECKLIST_PASSWORD_PROBLEMS];
  const checklist = shown.map((problem) => ({
    problem,
    status: statusOf(problem, password, problems),
  }));
  const matches = password !== '' && password === input.confirmation;
  return { checklist, matches, valid: password !== '' && problems.length === 0 && matches };
}

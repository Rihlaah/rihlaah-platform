import { hajjRegistrationSchema } from '@/lib/validations/hajj-registration.schema';
import {
  type HajjFieldIssue,
  type HajjRegistrationRules,
  registrationRuleIssues,
  toFieldErrors,
  zodIssuesToFieldIssues,
} from '@/lib/validations/hajj-registration-rules';

import { type HajjRegistrationForm, toRegistrationPayload } from './registration-form-state';

// Card #683: the check right before sending, with the same schema and rules as the server, so a
// visitor sees every Dutch message next to its field at once, in the order of the form.

export type FieldErrors = Record<string, string>;

const FORM_ORDER = [
  'first_name',
  'last_name',
  'gender',
  'email',
  'phone',
  'passport_number',
  'companion_count',
  'photo_path',
  'passport_path',
  'consent',
];

function positionOf(issue: HajjFieldIssue): number {
  const index = FORM_ORDER.indexOf(issue.path);
  return index < 0 ? FORM_ORDER.length : index;
}

export function validateRegistrationForm(
  form: HajjRegistrationForm,
  rules: HajjRegistrationRules,
): FieldErrors {
  const payload = toRegistrationPayload(form, '');
  const parsed = hajjRegistrationSchema.safeParse(payload);
  const issues = [
    ...(parsed.success ? [] : zodIssuesToFieldIssues(parsed.error)),
    ...registrationRuleIssues(payload, rules),
  ];
  return toFieldErrors([...issues].sort((first, second) => positionOf(first) - positionOf(second)));
}

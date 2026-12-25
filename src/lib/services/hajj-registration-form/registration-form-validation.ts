import { createHajjRegistrationSchema } from '@/lib/validations/hajj-registration.schema';
import {
  type HajjFieldIssue,
  type HajjRegistrationRules,
  registrationRuleIssues,
  toFieldErrors,
  zodIssuesToFieldIssues,
} from '@/lib/validations/hajj-registration-rules';

import { type HajjRegistrationForm, toRegistrationPayload } from './registration-form-state';

// Card #683: the check right before sending, with the same schema and rules as the server, so a
// visitor sees every message next to its field at once, in the order of the form. Card #703: the
// messages are in the language of the visitor (`translate` reads hajj.public.validation).
import type { Translate } from '@/lib/i18n/translate';

export type FieldErrors = Record<string, string>;

const FORM_ORDER = [
  'first_name',
  'last_name',
  'gender',
  'email',
  'phone',
  'passport_number',
  'registered_for',
  'contact_relation',
  'contact_first_name',
  'contact_last_name',
  'nusuk_status',
  'wheelchair',
  'nationality',
  'passport_expiry_date',
  'companion_count',
  'photo_path',
  'passport_path',
  'consent',
];

// The request body has no blank choice, so the schema of the route cannot ask for it.
function choiceIssues(
  form: HajjRegistrationForm,
  rules: HajjRegistrationRules,
  translate: Translate,
): HajjFieldIssue[] {
  const isMissing = rules.features?.other && !form.answers.registered_for;
  return isMissing ? [{ path: 'registered_for', message: translate('registeredForRequired') }] : [];
}

function positionOf(issue: HajjFieldIssue): number {
  const index = FORM_ORDER.indexOf(issue.path);
  return index < 0 ? FORM_ORDER.length : index;
}

export function validateRegistrationForm(
  form: HajjRegistrationForm,
  rules: HajjRegistrationRules,
  translate: Translate,
): FieldErrors {
  const payload = toRegistrationPayload(form, '', rules);
  const parsed = createHajjRegistrationSchema(translate).safeParse(payload);
  const issues = [
    ...(parsed.success ? [] : zodIssuesToFieldIssues(parsed.error)),
    ...registrationRuleIssues(payload, rules, translate),
    ...choiceIssues(form, rules, translate),
  ];
  return toFieldErrors([...issues].sort((first, second) => positionOf(first) - positionOf(second)));
}

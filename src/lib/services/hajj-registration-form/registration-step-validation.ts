import {
  hajjAddressSchema,
  hajjContactSchema,
  hajjEmergencySchema,
  hajjPersonSchema,
  hajjRegistrationSchema,
} from '@/lib/validations/hajj-registration.schema';
import {
  type HajjFieldIssue,
  type HajjRegistrationRules,
  registrationRuleIssues,
  toFieldErrors,
  zodIssuesToFieldIssues,
} from '@/lib/validations/hajj-registration-rules';

import { toRegistrationPayload, totalPersons } from './registration-form-state';

import type { HajjRegistrationForm, HajjWizardStep, PartyCounts } from './registration-form-state';
import type { z } from 'zod';

// Card #683: the checks of each wizard step, with the same schema and rules as the server, so a
// visitor sees the Dutch message next to the field before anything is sent.

export type FieldErrors = Record<string, string>;

function issuesOf(schema: z.ZodType, value: unknown, prefix: string): HajjFieldIssue[] {
  const parsed = schema.safeParse(value);
  if (parsed.success) {
    return [];
  }
  return zodIssuesToFieldIssues(parsed.error).map((issue) => ({
    ...issue,
    path: issue.path ? `${prefix}.${issue.path}` : prefix,
  }));
}

export function validatePartyStep(counts: PartyCounts, maxPersons: number): FieldErrors {
  if (counts.adult < 1) {
    return { counts: 'Meld minimaal één volwassene aan.' };
  }
  if (totalPersons(counts) > maxPersons) {
    return { counts: `U kunt met maximaal ${maxPersons} personen aanmelden.` };
  }
  return {};
}

export function validateMainApplicantStep(form: HajjRegistrationForm): FieldErrors {
  return toFieldErrors([
    ...issuesOf(hajjContactSchema, form.contact, 'contact'),
    ...issuesOf(hajjAddressSchema, form.address, 'address'),
    ...issuesOf(hajjEmergencySchema, form.emergency, 'emergency'),
  ]);
}

function ruleIssuesOf(form: HajjRegistrationForm, rules: HajjRegistrationRules): HajjFieldIssue[] {
  const payload = toRegistrationPayload(form, '');
  const parsed = hajjRegistrationSchema.safeParse({ ...payload, consent: true });
  // The rules need parsed persons; when a field is still invalid, fall back to the raw values.
  const input = parsed.success ? parsed.data : (payload as never);
  return registrationRuleIssues(input, rules);
}

/** One person of step 3: its fields, its documents and duplicates with the persons before it. */
export function validatePersonStep(
  form: HajjRegistrationForm,
  index: number,
  rules: HajjRegistrationRules,
): FieldErrors {
  const payload = toRegistrationPayload(form, '');
  const prefix = `persons.${index}`;
  const ownRuleIssues = ruleIssuesOf(form, rules).filter((issue) =>
    issue.path.startsWith(`${prefix}.`),
  );
  return toFieldErrors([
    ...issuesOf(hajjPersonSchema, payload.persons[index], prefix),
    ...ownRuleIssues,
  ]);
}

/** Everything, right before sending. */
export function validateWholeForm(
  form: HajjRegistrationForm,
  rules: HajjRegistrationRules,
): FieldErrors {
  const issues = issuesOf(hajjRegistrationSchema, toRegistrationPayload(form, ''), '').map(
    (issue) => ({ ...issue, path: issue.path.replace(/^\./, '') }),
  );
  return toFieldErrors([...issues, ...ruleIssuesOf(form, rules)]);
}

/** Where the first error of a full check lives: step 2, or a person of step 3, or step 4. */
export function locateFirstError(
  errors: FieldErrors,
): { step: HajjWizardStep; personIndex: number } | null {
  const first = Object.keys(errors)[0];
  if (!first) {
    return null;
  }
  const personMatch = /^persons\.(\d+)\./.exec(first);
  if (personMatch) {
    return { step: 3, personIndex: Number(personMatch[1]) };
  }
  if (/^(contact|address|emergency)\./.test(first)) {
    return { step: 2, personIndex: 0 };
  }
  return { step: 4, personIndex: 0 };
}

import type { HajjPotentialFields, HajjPotentialQuestionRules } from './potential-types';

// Card #860: the pure rules about the fields of a potential, shared by the pages and the server.

const ALWAYS_NEEDED = [
  'first_name',
  'last_name',
  'gender',
  'email',
  'phone',
  'passport_number',
] as const;

const CONTACT_PERSON_NEEDED = [
  'contact_relation',
  'contact_first_name',
  'contact_last_name',
] as const;

export function mergeFields(
  typed: HajjPotentialFields,
  corrections: HajjPotentialFields,
): HajjPotentialFields {
  return { ...typed, ...corrections };
}

export function isFilled(value: unknown): boolean {
  if (typeof value === 'string') {
    return value.trim() !== '';
  }
  return value !== undefined && value !== null;
}

function joinedName(first: unknown, last: unknown): string {
  return [first, last]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
}

export function potentialNameOf(fields: HajjPotentialFields): string {
  return (
    joinedName(fields.first_name, fields.last_name) ||
    joinedName(fields.contact_first_name, fields.contact_last_name)
  );
}

function neededValuesOf(fields: HajjPotentialFields, rules: HajjPotentialQuestionRules) {
  const forOther = rules.features.other && fields.registered_for === 'other';
  const answers = fields.custom_answers ?? {};
  return [
    ...ALWAYS_NEEDED.map((name) => fields[name]),
    ...(forOther ? CONTACT_PERSON_NEEDED.map((name) => fields[name]) : []),
    ...rules.customQuestions
      .filter((question) => question.required)
      .map((question) => answers[question.id]),
  ];
}

/** How many of the fields a registration needs are filled in; the photos do not count. */
export function completenessOf(
  fields: HajjPotentialFields,
  rules: HajjPotentialQuestionRules,
): { filled: number; needed: number } {
  const values = neededValuesOf(fields, rules);
  return { filled: values.filter(isFilled).length, needed: values.length };
}

function isSameValue(shown: unknown, edited: unknown): boolean {
  if (!isFilled(shown) && !isFilled(edited)) {
    return true;
  }
  return JSON.stringify(shown) === JSON.stringify(edited);
}

/** The entries of `edited` that differ from what is shown. */
export function diffFields(
  shown: HajjPotentialFields,
  edited: HajjPotentialFields,
): HajjPotentialFields {
  const changed = Object.entries(edited).filter(
    ([name, value]) => !isSameValue(shown[name as keyof HajjPotentialFields], value),
  );
  return Object.fromEntries(changed) as HajjPotentialFields;
}

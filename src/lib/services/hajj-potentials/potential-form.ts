import type {
  HajjPotentialField,
  HajjPotentialFields,
  HajjPotentialQuestionRules,
} from './potential-types';

// Card #860: which inputs the detail page shows for a potential and how their values are read and
// written. An organiser's own question has the path `custom_answers.<id>`.

export type HajjPotentialInputKind =
  'text' | 'email' | 'tel' | 'date' | 'number' | 'select' | 'tick';

export interface HajjPotentialInput {
  path: string;
  name: HajjPotentialField;
  kind: HajjPotentialInputKind;
  options?: readonly string[];
  /** The organiser's own question, with its wording. */
  question?: { id: string; label: string; isYesNo: boolean };
}

export const HAJJ_POTENTIAL_OPTIONS = {
  gender: ['male', 'female'],
  registered_for: ['self', 'other'],
  nusuk_status: ['no', 'yes', 'busy'],
  wheelchair: ['no', 'far', 'always'],
  custom: ['yes', 'no'],
} as const;

const input = (
  name: Exclude<HajjPotentialField, 'custom_answers'>,
  kind: HajjPotentialInputKind,
  options?: readonly string[],
): HajjPotentialInput => ({ path: name, name, kind, options });

function mainInputs(): HajjPotentialInput[] {
  return [
    input('first_name', 'text'),
    input('last_name', 'text'),
    input('gender', 'select', HAJJ_POTENTIAL_OPTIONS.gender),
    input('email', 'email'),
    input('phone', 'tel'),
    input('passport_number', 'text'),
    input('companion_count', 'number'),
  ];
}

function otherInputs(values: HajjPotentialFields): HajjPotentialInput[] {
  const whom = input('registered_for', 'select', HAJJ_POTENTIAL_OPTIONS.registered_for);
  if (values.registered_for !== 'other') {
    return [whom];
  }
  return [
    whom,
    input('contact_relation', 'text'),
    input('contact_first_name', 'text'),
    input('contact_last_name', 'text'),
  ];
}

function questionInputs({ features }: HajjPotentialQuestionRules): HajjPotentialInput[] {
  const byQuestion = {
    nusuk: input('nusuk_status', 'select', HAJJ_POTENTIAL_OPTIONS.nusuk_status),
    wheelchair: input('wheelchair', 'select', HAJJ_POTENTIAL_OPTIONS.wheelchair),
    nationality: input('nationality', 'text'),
    valid_until: input('passport_expiry_date', 'date'),
    call_me: input('call_me', 'tick'),
  };
  return features.questions.map((question) => byQuestion[question]);
}

function customInputs({ customQuestions }: HajjPotentialQuestionRules): HajjPotentialInput[] {
  return customQuestions.map((question) => {
    const isYesNo = question.kind === 'yes_no';
    return {
      path: `custom_answers.${question.id}`,
      name: 'custom_answers',
      kind: isYesNo ? 'select' : 'text',
      options: isYesNo ? HAJJ_POTENTIAL_OPTIONS.custom : undefined,
      question: { id: question.id, label: question.label, isYesNo },
    };
  });
}

/** The inputs of the season's form; answers of features that are off are not shown. */
export function potentialInputsOf(
  rules: HajjPotentialQuestionRules,
  values: HajjPotentialFields,
): HajjPotentialInput[] {
  const { features } = rules;
  return [
    ...mainInputs(),
    ...(features.other ? otherInputs(values) : []),
    ...questionInputs(rules),
    ...(features.updates ? [input('news_mail', 'tick'), input('news_wa', 'tick')] : []),
    ...customInputs(rules),
  ];
}

export function valueOfInput(values: HajjPotentialFields, field: HajjPotentialInput): unknown {
  return field.question ? values.custom_answers?.[field.question.id] : values[field.name];
}

/** The text of a stored value in an input or a select. */
export function textOfValue(value: unknown): string {
  if (typeof value === 'boolean') {
    return value ? 'yes' : 'no';
  }
  return value === undefined || value === null ? '' : String(value);
}

function storedValue(field: HajjPotentialInput, raw: string | boolean): unknown {
  if (field.kind === 'number') {
    return raw === '' ? null : Number(raw);
  }
  if (field.question?.isYesNo && raw !== '') {
    return raw === 'yes';
  }
  return raw;
}

/** The part of the fields that changes when the organiser types `raw` in an input. */
export function changeOfInput(
  values: HajjPotentialFields,
  field: HajjPotentialInput,
  raw: string | boolean,
): HajjPotentialFields {
  const value = storedValue(field, raw);
  if (!field.question) {
    return { [field.name]: value };
  }
  const answers = { ...values.custom_answers, [field.question.id]: value as string | boolean };
  return { custom_answers: answers };
}

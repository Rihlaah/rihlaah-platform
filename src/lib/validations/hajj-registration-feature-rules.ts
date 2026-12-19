import type { HajjRegistrationInput } from './hajj-registration.schema';
import type { HajjFieldIssue } from './hajj-registration-rules';
import type { Translate } from '@/lib/i18n/translate';
import type { HajjCustomQuestion } from '@/lib/types/hajj';
import type { HajjSeasonFeatures } from '@/lib/types/hajj-season-features';

// Card #763: which answers of the optional season features a registration may carry. An answer
// of a feature that is off is refused (the page never asked for it); registering for someone else
// needs the contact person.

export type FeatureAnswers = Partial<
  Pick<
    HajjRegistrationInput,
    | 'registered_for'
    | 'contact_relation'
    | 'contact_first_name'
    | 'contact_last_name'
    | 'nusuk_status'
    | 'wheelchair'
    | 'nationality'
    | 'passport_expiry_date'
    | 'call_me'
    | 'news_mail'
    | 'news_wa'
    | 'custom_answers'
  >
>;
type Answers = FeatureAnswers;

const QUESTION_ANSWERS: Array<[keyof Answers, string]> = [
  ['nusuk_status', 'nusuk'],
  ['wheelchair', 'wheelchair'],
  ['nationality', 'nationality'],
  ['passport_expiry_date', 'valid_until'],
  ['call_me', 'call_me'],
];

const OTHER_ANSWERS: Array<keyof Answers> = [
  'registered_for',
  'contact_relation',
  'contact_first_name',
  'contact_last_name',
];

const UPDATE_ANSWERS: Array<keyof Answers> = ['news_mail', 'news_wa'];

function present(value: unknown): boolean {
  return value !== undefined && value !== '';
}

function refused(answers: Array<keyof Answers>, input: Answers, translate: Translate) {
  return answers
    .filter((field) => present(input[field]))
    .map((path): HajjFieldIssue => ({ path, message: translate('technical') }));
}

function missingContact(input: Answers, translate: Translate): HajjFieldIssue[] {
  if (input.registered_for !== 'other') {
    return [];
  }
  const required: Array<keyof Answers> = [
    'contact_relation',
    'contact_first_name',
    'contact_last_name',
  ];
  return required
    .filter((field) => !present(input[field]))
    .map((path): HajjFieldIssue => ({ path, message: translate('contactRequired') }));
}

function customAnswerIssues(
  input: Answers,
  questions: readonly HajjCustomQuestion[],
  translate: Translate,
): HajjFieldIssue[] {
  const answers = input.custom_answers ?? {};
  const unknown = Object.keys(answers)
    .filter((id) => !questions.some((question) => question.id === id))
    .map((id): HajjFieldIssue => ({
      path: `custom_answers.${id}`,
      message: translate('technical'),
    }));
  const wrong = questions.flatMap((question) =>
    customAnswerIssue(question, answers[question.id], translate),
  );
  return [...unknown, ...wrong];
}

function customAnswerIssue(
  question: HajjCustomQuestion,
  answer: string | boolean | undefined,
  translate: Translate,
): HajjFieldIssue[] {
  const path = `custom_answers.${question.id}`;
  const empty = answer === undefined || answer === '';
  if (empty) {
    return question.required ? [{ path, message: translate('customRequired') }] : [];
  }
  const rightType =
    question.kind === 'yes_no' ? typeof answer === 'boolean' : typeof answer === 'string';
  return rightType ? [] : [{ path, message: translate('technical') }];
}

export function featureAnswerIssues(
  input: Answers,
  season: { features: HajjSeasonFeatures; customQuestions?: readonly HajjCustomQuestion[] },
  translate: Translate,
): HajjFieldIssue[] {
  const { features, customQuestions = [] } = season;
  const asked = QUESTION_ANSWERS.filter(([, question]) =>
    features.questions.includes(question as never),
  ).map(([field]) => field);
  const questionFields = QUESTION_ANSWERS.map(([field]) => field).filter(
    (field) => !asked.includes(field),
  );
  return [
    ...refused(questionFields, input, translate),
    ...(features.other
      ? missingContact(input, translate)
      : refused(OTHER_ANSWERS, input, translate)),
    ...(features.updates ? [] : refused(UPDATE_ANSWERS, input, translate)),
    ...customAnswerIssues(input, customQuestions, translate),
  ];
}

const EXTRA_KEYS = [
  'registered_for',
  'contact_relation',
  'nusuk_status',
  'wheelchair',
  'call_me',
  'news_mail',
  'news_wa',
] as const;

/** The `extras` object of the RPC payload: only the answers that are present. */
export function extrasOf(input: Answers): Record<string, unknown> {
  const extras: Record<string, unknown> = {};
  for (const key of EXTRA_KEYS) {
    if (present(input[key])) {
      extras[key] = input[key];
    }
  }
  const custom = Object.entries(input.custom_answers ?? {}).filter(([, answer]) => answer !== '');
  if (custom.length > 0) {
    extras.custom = Object.fromEntries(custom);
  }
  return extras;
}

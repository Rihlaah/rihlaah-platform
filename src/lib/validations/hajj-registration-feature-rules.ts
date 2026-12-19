import type { HajjRegistrationInput } from './hajj-registration.schema';
import type { HajjFieldIssue } from './hajj-registration-rules';
import type { Translate } from '@/lib/i18n/translate';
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

export function featureAnswerIssues(
  input: Answers,
  features: HajjSeasonFeatures,
  translate: Translate,
): HajjFieldIssue[] {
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
  return extras;
}

import { type HajjCustomQuestion } from '@/lib/types/hajj';
import { type HajjSeasonFeatures, NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';

// Card #763: the answers of the optional season features in the registration form. They live in
// one object next to the base form, so a form stored before the features existed still loads.
// The payload carries only the answers of the features that are on (the server refuses the rest).

export interface HajjFormAnswers {
  /** Blank until chosen; a first registration is for the visitor (see `forReader`). */
  registered_for: '' | 'self' | 'other';
  contact_relation: string;
  contact_first_name: string;
  contact_last_name: string;
  nusuk_status: '' | 'no' | 'yes' | 'busy';
  wheelchair: '' | 'no' | 'far' | 'always';
  nationality: string;
  passport_expiry_date: string;
  call_me: boolean;
  news_mail: boolean;
  news_wa: boolean;
  /** Answers to the organiser's own questions, by question id. */
  custom: Record<string, string | boolean>;
}

export const EMPTY_ANSWERS: HajjFormAnswers = {
  registered_for: '',
  contact_relation: '',
  contact_first_name: '',
  contact_last_name: '',
  nusuk_status: '',
  wheelchair: '',
  nationality: '',
  passport_expiry_date: '',
  call_me: false,
  news_mail: false,
  news_wa: false,
  custom: {},
};

const REGISTERED_FOR = ['', 'self', 'other'];
const NUSUK = ['', 'no', 'yes', 'busy'];
const WHEELCHAIR = ['', 'no', 'far', 'always'];

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function choice<T extends string>(value: unknown, allowed: string[]): T {
  return (allowed.includes(value as string) ? value : '') as T;
}

function storedCustom(raw: unknown): HajjFormAnswers['custom'] {
  const entries =
    raw && typeof raw === 'object'
      ? Object.entries(raw).filter(
          ([, answer]) => typeof answer === 'string' || typeof answer === 'boolean',
        )
      : [];
  return Object.fromEntries(entries);
}

function customPayload(
  answers: HajjFormAnswers,
  questions: readonly HajjCustomQuestion[],
): Record<string, unknown> {
  const given = questions
    .map((question) => [question.id, answers.custom[question.id]] as const)
    .filter(([, answer]) => typeof answer === 'boolean' || (!!answer && answer.trim() !== ''))
    .map(([id, answer]) => [id, typeof answer === 'string' ? answer.trim() : answer]);
  return given.length > 0 ? { custom_answers: Object.fromEntries(given) } : {};
}

/** What localStorage held, as complete answers; anything odd is dropped. */
export function parseStoredAnswers(raw: unknown): HajjFormAnswers {
  const stored = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    registered_for: choice(stored.registered_for, REGISTERED_FOR),
    contact_relation: text(stored.contact_relation),
    contact_first_name: text(stored.contact_first_name),
    contact_last_name: text(stored.contact_last_name),
    nusuk_status: choice(stored.nusuk_status, NUSUK),
    wheelchair: choice(stored.wheelchair, WHEELCHAIR),
    nationality: text(stored.nationality),
    passport_expiry_date: text(stored.passport_expiry_date),
    call_me: stored.call_me === true,
    news_mail: stored.news_mail === true,
    news_wa: stored.news_wa === true,
    custom: storedCustom(stored.custom),
  };
}

function otherAnswers(answers: HajjFormAnswers): Record<string, unknown> {
  if (answers.registered_for !== 'other') {
    return { registered_for: 'self' };
  }
  return {
    registered_for: 'other',
    contact_relation: answers.contact_relation,
    contact_first_name: answers.contact_first_name,
    contact_last_name: answers.contact_last_name,
  };
}

function questionAnswers(
  answers: HajjFormAnswers,
  features: HajjSeasonFeatures,
): Record<string, unknown> {
  const asked = (question: string) => features.questions.some((name) => name === question);
  return {
    ...(asked('nusuk') && answers.nusuk_status ? { nusuk_status: answers.nusuk_status } : {}),
    ...(asked('wheelchair') && answers.wheelchair ? { wheelchair: answers.wheelchair } : {}),
    ...(asked('nationality') && answers.nationality
      ? { nationality: answers.nationality.toUpperCase() }
      : {}),
    ...(asked('valid_until') && answers.passport_expiry_date
      ? { passport_expiry_date: answers.passport_expiry_date }
      : {}),
    ...(asked('call_me') ? { call_me: answers.call_me } : {}),
  };
}

/** The answers that go into the request body: only those of the features that are on. */
export function answersPayload(
  answers: HajjFormAnswers,
  features: HajjSeasonFeatures = NO_HAJJ_FEATURES,
  customQuestions: readonly HajjCustomQuestion[] = [],
): Record<string, unknown> {
  return {
    ...(features.other ? otherAnswers(answers) : {}),
    ...questionAnswers(answers, features),
    ...(features.updates ? { news_mail: answers.news_mail, news_wa: answers.news_wa } : {}),
    ...customPayload(answers, customQuestions),
  };
}

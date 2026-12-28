// The registration form of the Demo Travel Hajj page: its values, its checks and the request body.

import {
  type HajjPhotoField,
  parseStoredPhotosFailed,
  unsentPhotosOf,
} from '@/lib/hajj-photo/unsent-photos';

import type { HajjPageData, HajjPageFeatures } from './hajj-page-types';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

export interface HajjFormValues {
  /** Blank until chosen; a first registration is for the visitor (see `withWhoDefault`). */
  who: '' | 'self' | 'other';
  contact_name: string;
  relation: string;
  first_name: string;
  last_name: string;
  gender: '' | 'male' | 'female';
  email: string;
  phone: string;
  passport: string;
  mates: number;
  photo_path: string | null;
  passport_path: string | null;
  /** Photos whose upload failed for a technical reason; the form may be sent without them. */
  photos_failed: HajjPhotoField[];
  nusuk: '' | 'no' | 'yes' | 'busy';
  wheelchair: '' | 'no' | 'far' | 'always';
  nationality: string;
  valid_until: string;
  call_me: boolean;
  news_mail: boolean;
  news_wa: boolean;
  /** Answers to the organiser's own questions, by question id. */
  custom: Record<string, string | boolean>;
  consent: boolean;
}

export const EMPTY_FORM: HajjFormValues = {
  who: '',
  contact_name: '',
  relation: '',
  first_name: '',
  last_name: '',
  gender: '',
  email: '',
  phone: '',
  passport: '',
  mates: 0,
  photo_path: null,
  passport_path: null,
  photos_failed: [],
  nusuk: '',
  wheelchair: '',
  nationality: '',
  valid_until: '',
  call_me: false,
  news_mail: false,
  news_wa: false,
  custom: {},
  consent: false,
};

export type HajjFieldKey = keyof HajjFormValues;
export type HajjFormErrors = Partial<Record<HajjFieldKey, string>>;
export type HajjFormPart = 0 | 1 | 2;

/** The questions with a check, in the order they are asked, and the part of the form they are in. */
const PART_OF: [HajjFieldKey, HajjFormPart][] = [
  ['who', 0],
  ['contact_name', 0],
  ['relation', 0],
  ['first_name', 0],
  ['last_name', 0],
  ['gender', 0],
  ['email', 0],
  ['phone', 0],
  ['passport', 0],
  ['photo_path', 1],
  ['passport_path', 1],
  ['custom', 1],
  ['consent', 2],
];

export const CHECKED_FIELDS = PART_OF.map(([field]) => field);

export function partOf(field: HajjFieldKey): HajjFormPart {
  return PART_OF.find(([key]) => key === field)?.[1] ?? 0;
}

export const PATH_FIELD: Record<NusukPhotoKind, 'photo_path' | 'passport_path'> = {
  pasfoto: 'photo_path',
  passport: 'passport_path',
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[0-9][0-9\s()-]{7,19}$/;
const PASSPORT_NUMBER = /^[A-Za-z0-9]{5,20}$/;
const FULL_NAME = /\S+\s+\S+/;

export const isEmail = (value: string) => EMAIL.test(value.trim());

type Check = (values: HajjFormValues, data: HajjPageData) => string;

const registersOther = (values: HajjFormValues, data: HajjPageData) =>
  data.features.other && values.who === 'other';

function emailMessage({ email }: HajjFormValues): string {
  if (!email.trim()) {
    return 'Vul je e-mailadres in.';
  }
  return isEmail(email) ? '' : 'Vul een geldig e-mailadres in.';
}

function phoneMessage({ phone }: HajjFormValues): string {
  if (!phone.trim()) {
    return 'Vul je telefoonnummer in.';
  }
  return PHONE.test(phone.trim())
    ? ''
    : 'Vul een geldig telefoonnummer in, bijvoorbeeld 0612345678.';
}

const needs = (isMissing: boolean, message: string) => (isMissing ? message : '');

function isAnswered(answer: string | boolean | undefined): boolean {
  return typeof answer === 'boolean' || (typeof answer === 'string' && answer.trim() !== '');
}

/** An empty slot that is not the result of a failed upload. */
function isLeftOut(values: HajjFormValues, field: HajjPhotoField): boolean {
  return !values[field] && !unsentPhotosOf(values).includes(field);
}

const CHECKS: Partial<Record<HajjFieldKey, Check>> = {
  who: (values, data) =>
    needs(data.features.other && !values.who, 'Kies voor wie je deze aanmelding doet.'),
  contact_name: (values, data) =>
    needs(
      registersOther(values, data) && !FULL_NAME.test(values.contact_name.trim()),
      'Vul je voornaam en achternaam in.',
    ),
  relation: (values, data) =>
    needs(registersOther(values, data) && !values.relation, 'Kies je relatie met de reiziger.'),
  first_name: (values) =>
    needs(!values.first_name.trim(), 'Vul je voornaam in zoals in je paspoort.'),
  last_name: (values) =>
    needs(!values.last_name.trim(), 'Vul je achternaam in zoals in je paspoort.'),
  gender: (values) => needs(!values.gender, 'Kies man of vrouw.'),
  email: emailMessage,
  phone: phoneMessage,
  passport: (values) =>
    needs(
      !PASSPORT_NUMBER.test(values.passport.replace(/\s/g, '')),
      'Vul je paspoortnummer in (letters en cijfers).',
    ),
  photo_path: (values, data) =>
    needs(
      data.requirements.pasfoto === 'required' && isLeftOut(values, 'photo_path'),
      'Voeg je pasfoto toe.',
    ),
  passport_path: (values, data) =>
    needs(
      data.requirements.passport === 'required' && isLeftOut(values, 'passport_path'),
      'Voeg de foto van je paspoort toe.',
    ),
  custom: (values, data) => {
    const missing = data.customQuestions.find(
      (question) => question.required && !isAnswered(values.custom[question.id]),
    );
    return needs(!!missing, `Beantwoord de vraag: ${missing?.label ?? ''}`);
  },
  consent: (values) => needs(!values.consent, 'Geef toestemming om je aanmelding te versturen.'),
};

/** The errors of these fields; a field without one is left out. */
export function checkFields(
  fields: HajjFieldKey[],
  values: HajjFormValues,
  data: HajjPageData,
): HajjFormErrors {
  const errors: HajjFormErrors = {};
  for (const field of fields) {
    const message = CHECKS[field]?.(values, data) ?? '';
    if (message) {
      errors[field] = message;
    }
  }
  return errors;
}

/**
 * The values as the visitor sees them. The first registration from a device is for the visitor until
 * they say otherwise; for a further person the choice is theirs to make.
 */
export function withWhoDefault(values: HajjFormValues, isAnother: boolean): HajjFormValues {
  return isAnother || values.who ? values : { ...values, who: 'self' };
}

const OTHER_NATIONALITY = 'other';

export const NATIONALITIES: [string, string][] = [
  ['NL', 'Nederlandse'],
  ['BE', 'Belgische'],
  ['MA', 'Marokkaanse'],
  ['TR', 'Turkse'],
  [OTHER_NATIONALITY, 'Anders'],
];

export const RELATIONS = [
  'Vader of moeder',
  'Partner',
  'Broer of zus',
  'Kind',
  'Ander familielid',
  'Vriend of kennis',
];

function contactAnswers(values: HajjFormValues): Record<string, unknown> {
  if (values.who !== 'other') {
    return { registered_for: 'self' };
  }
  const [firstName, ...lastNames] = values.contact_name.trim().split(/\s+/);
  return {
    registered_for: 'other',
    contact_relation: values.relation,
    contact_first_name: firstName,
    contact_last_name: lastNames.join(' '),
  };
}

function questionAnswers(
  values: HajjFormValues,
  features: HajjPageFeatures,
): Record<string, unknown> {
  const answers: [boolean, string, unknown][] = [
    [features.questions.includes('nusuk'), 'nusuk_status', values.nusuk],
    [features.questions.includes('wheelchair'), 'wheelchair', values.wheelchair],
    [
      features.questions.includes('nationality') && values.nationality !== OTHER_NATIONALITY,
      'nationality',
      values.nationality,
    ],
    [features.questions.includes('valid_until'), 'passport_expiry_date', values.valid_until],
    [features.questions.includes('call_me'), 'call_me', values.call_me],
  ];
  return Object.fromEntries(
    answers
      .filter(([isAsked, , value]) => isAsked && value !== '')
      .map(([, key, value]) => [key, value]),
  );
}

function customAnswers(
  values: HajjFormValues,
  questions: HajjPageData['customQuestions'],
): Record<string, unknown> {
  const answers = questions
    .filter((question) => isAnswered(values.custom[question.id]))
    .map((question) => {
      const answer = values.custom[question.id];
      return [question.id, typeof answer === 'string' ? answer.trim() : answer];
    });
  return answers.length > 0 ? { custom_answers: Object.fromEntries(answers) } : {};
}

/** The request body: only the answers of the features that are on (the server refuses the rest). */
export function toPayload(
  values: HajjFormValues,
  asked: Pick<HajjPageData, 'features' | 'customQuestions'>,
  website: string,
): Record<string, unknown> {
  const { features, customQuestions: questions } = asked;
  const unsent = unsentPhotosOf(values);
  return {
    first_name: values.first_name.trim(),
    last_name: values.last_name.trim(),
    gender: values.gender,
    email: values.email.trim(),
    phone: values.phone.trim(),
    passport_number: values.passport.replace(/\s/g, ''),
    companion_count: values.mates,
    consent: values.consent,
    website,
    ...(values.photo_path ? { photo_path: values.photo_path } : {}),
    ...(values.passport_path ? { passport_path: values.passport_path } : {}),
    ...(unsent.length ? { photos_failed: unsent } : {}),
    ...(features.other ? contactAnswers(values) : {}),
    ...questionAnswers(values, features),
    ...customAnswers(values, questions),
    ...(features.updates ? { news_mail: values.news_mail, news_wa: values.news_wa } : {}),
  };
}

const SERVER_FIELD: Record<string, HajjFieldKey> = {
  passport_number: 'passport',
  companion_count: 'mates',
  contact_first_name: 'contact_name',
  contact_last_name: 'contact_name',
  contact_relation: 'relation',
  nusuk_status: 'nusuk',
  passport_expiry_date: 'valid_until',
};

/** The refusals of the server, on the fields of this form. */
export function toFormErrors(fields: Record<string, string>): HajjFormErrors {
  const entries = Object.entries(fields).map(([name, message]) => [
    name.startsWith('custom_answers') ? 'custom' : (SERVER_FIELD[name] ?? name),
    message,
  ]);
  return Object.fromEntries(entries.filter(([name]) => (name as string) in EMPTY_FORM));
}

/** What localStorage held; a missing or odd value falls back to empty. */
export function parseStoredValues(raw: string | null): HajjFormValues {
  try {
    const stored = JSON.parse(raw ?? 'null') as Partial<Record<HajjFieldKey, unknown>> | null;
    const known = Object.entries(EMPTY_FORM).map(([key, empty]) => {
      const value = stored?.[key as HajjFieldKey];
      const isUsable = empty === null ? typeof value === 'string' : typeof value === typeof empty;
      return [key, isUsable ? value : empty];
    });
    return {
      ...(Object.fromEntries(known) as HajjFormValues),
      photos_failed: parseStoredPhotosFailed(stored?.photos_failed),
      consent: false,
    };
  } catch {
    return EMPTY_FORM;
  }
}

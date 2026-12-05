import type { HajjPersonType, HajjRelationship } from '@/lib/validations/hajj-registration.schema';

// Card #683: the state of the registration wizard and how it becomes the API payload. Pure: the
// hooks keep it in React state and in localStorage (typed data only, never files).

export const HAJJ_WIZARD_STEP = { party: 1, mainApplicant: 2, persons: 3, review: 4 } as const;
// 1 who comes, 2 main applicant, 3 one person at a time, 4 check and send.
export type HajjWizardStep = (typeof HAJJ_WIZARD_STEP)[keyof typeof HAJJ_WIZARD_STEP];

const FORM_VERSION = 1;
const DRAFT_REUSE_HOURS = 23;
const MILLISECONDS_PER_HOUR = 3_600_000;
const PERSON_TYPE_ORDER: HajjPersonType[] = ['adult', 'child', 'baby'];

export type PartyCounts = Record<HajjPersonType, number>;

export interface HajjPersonForm {
  person_type: HajjPersonType;
  relationship: HajjRelationship | '';
  first_name: string;
  last_name: string;
  gender: '' | 'male' | 'female';
  date_of_birth: string;
  nationality: string;
  email: string;
  phone: string;
  nusuk_account_email: string;
  nusuk_email_differs: boolean;
  passport_number: string;
  passport_expiry_date: string;
  passport_path: string | null;
  photo_path: string | null;
}

export interface HajjDraftRef {
  id: string;
  token: string;
  createdAt: number;
}

export interface HajjRegistrationForm {
  version: typeof FORM_VERSION;
  step: HajjWizardStep;
  personIndex: number;
  counts: PartyCounts;
  contact: { first_name: string; last_name: string; email: string; phone: string };
  address: {
    street: string;
    house_number: string;
    postal_code: string;
    city: string;
    country_code: string;
  };
  emergency: { name: string; phone: string; relationship: string };
  persons: HajjPersonForm[];
  remarks: string;
  consent: boolean;
  draft: HajjDraftRef | null;
}

export function hajjRegistrationStorageKey(orgSlug: string, seasonSlug: string): string {
  return `rihlaah-hajj-aanmelding-${orgSlug}-${seasonSlug}`;
}

export function createEmptyPerson(personType: HajjPersonType): HajjPersonForm {
  return {
    person_type: personType,
    relationship: '',
    first_name: '',
    last_name: '',
    gender: '',
    date_of_birth: '',
    nationality: '',
    email: '',
    phone: '',
    nusuk_account_email: '',
    nusuk_email_differs: false,
    passport_number: '',
    passport_expiry_date: '',
    passport_path: null,
    photo_path: null,
  };
}

export function createEmptyForm(): HajjRegistrationForm {
  return {
    version: FORM_VERSION,
    step: 1,
    personIndex: 0,
    counts: { adult: 1, child: 0, baby: 0 },
    contact: { first_name: '', last_name: '', email: '', phone: '' },
    address: { street: '', house_number: '', postal_code: '', city: '', country_code: 'NL' },
    emergency: { name: '', phone: '', relationship: '' },
    persons: [{ ...createEmptyPerson('adult'), relationship: 'self' }],
    remarks: '',
    consent: false,
    draft: null,
  };
}

export function totalPersons(counts: PartyCounts): number {
  return counts.adult + counts.child + counts.baby;
}

function personsOfType(
  persons: HajjPersonForm[],
  type: HajjPersonType,
  count: number,
): HajjPersonForm[] {
  const existing = persons.filter((person) => person.person_type === type);
  return Array.from({ length: count }, (_, index) => existing[index] ?? createEmptyPerson(type));
}

/** Keeps what was typed per type; adults first, so person 0 is always the main applicant. */
export function resizePersons(persons: HajjPersonForm[], counts: PartyCounts): HajjPersonForm[] {
  const resized = PERSON_TYPE_ORDER.flatMap((type) => personsOfType(persons, type, counts[type]));
  return resized.map((person, index) => {
    if (index === 0) {
      return { ...person, relationship: 'self' };
    }
    return person.relationship === 'self' ? { ...person, relationship: '' } : person;
  });
}

export function withCounts(form: HajjRegistrationForm, counts: PartyCounts): HajjRegistrationForm {
  const persons = resizePersons(form.persons, counts);
  return { ...form, counts, persons, personIndex: Math.min(form.personIndex, persons.length - 1) };
}

function fillEmpty(value: string, fallback: string): string {
  return value.trim() ? value : fallback;
}

/** The main applicant travels too: copy the contact details into person 0 where still empty. */
export function prefillMainApplicant(form: HajjRegistrationForm): HajjRegistrationForm {
  const [main, ...others] = form.persons;
  if (!main) {
    return form;
  }
  const { contact } = form;
  const prefilled: HajjPersonForm = {
    ...main,
    first_name: fillEmpty(main.first_name, contact.first_name),
    last_name: fillEmpty(main.last_name, contact.last_name),
    email: fillEmpty(main.email, contact.email),
    phone: fillEmpty(main.phone, contact.phone),
  };
  return { ...form, persons: [prefilled, ...others] };
}

/** Uploads belong to one draft: a new draft means every photo must be added again. */
export function withoutDocuments(form: HajjRegistrationForm): HajjRegistrationForm {
  return {
    ...form,
    draft: null,
    persons: form.persons.map((person) => ({ ...person, passport_path: null, photo_path: null })),
  };
}

export function isDraftReusable(draft: HajjDraftRef | null, now: number = Date.now()): boolean {
  return !!draft && now - draft.createdAt < DRAFT_REUSE_HOURS * MILLISECONDS_PER_HOUR;
}

function nusukEmailOf(person: HajjPersonForm): string {
  return person.nusuk_email_differs ? person.nusuk_account_email : person.email;
}

function toPayloadPerson(person: HajjPersonForm, index: number) {
  const isAdult = person.person_type === 'adult';
  return {
    person_key: index,
    person_type: person.person_type,
    relationship: index === 0 ? 'self' : person.relationship,
    is_main_applicant: index === 0,
    first_name: person.first_name,
    last_name: person.last_name,
    gender: person.gender,
    date_of_birth: person.date_of_birth,
    nationality: person.nationality,
    email: isAdult ? person.email : null,
    phone: isAdult ? person.phone : null,
    nusuk_account_email: isAdult ? nusukEmailOf(person) : null,
    passport_number: person.passport_number,
    passport_expiry_date: person.passport_expiry_date,
    passport_path: person.passport_path,
    photo_path: person.photo_path,
  };
}

/** The body of POST registrations (contract §3, phase 1: no package or room). */
export function toRegistrationPayload(form: HajjRegistrationForm, honeypot: string) {
  const usesDraft = form.persons.some((person) => person.passport_path || person.photo_path);
  return {
    contact: form.contact,
    address: form.address,
    emergency: form.emergency,
    persons: form.persons.map(toPayloadPerson),
    remarks: form.remarks,
    consent: form.consent,
    draft_id: usesDraft ? (form.draft?.id ?? null) : null,
    draft_token: usesDraft ? (form.draft?.token ?? null) : null,
    website: honeypot,
  };
}

function isStoredForm(value: unknown): value is HajjRegistrationForm {
  const form = value as Partial<HajjRegistrationForm> | null;
  return (
    !!form &&
    form.version === FORM_VERSION &&
    Array.isArray(form.persons) &&
    form.persons.length > 0 &&
    typeof form.counts === 'object' &&
    typeof form.contact === 'object' &&
    typeof form.address === 'object' &&
    typeof form.emergency === 'object'
  );
}

/** What localStorage held, or null when it is missing, broken or from another version. */
export function parseStoredForm(raw: string | null): HajjRegistrationForm | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return isStoredForm(parsed) ? { ...createEmptyForm(), ...parsed } : null;
  } catch {
    return null;
  }
}

/** Stores the path the upload route returned on the person's passport or pasfoto. */
export function withDocumentPath(
  form: HajjRegistrationForm,
  target: { personIndex: number; kind: 'passport' | 'pasfoto'; path: string | null },
): HajjRegistrationForm {
  const field = target.kind === 'passport' ? 'passport_path' : 'photo_path';
  return {
    ...form,
    persons: form.persons.map((person, index) =>
      index === target.personIndex ? { ...person, [field]: target.path } : person,
    ),
  };
}

type PathContainer = Record<string, unknown> | unknown[];

function setAtPath(container: PathContainer, keys: string[], value: unknown): PathContainer {
  const [head, ...rest] = keys;
  const current = Array.isArray(container) ? container[Number(head)] : container[head];
  const child = rest.length ? setAtPath(current as PathContainer, rest, value) : value;
  if (Array.isArray(container)) {
    const copy = [...container];
    copy[Number(head)] = child;
    return copy;
  }
  return { ...container, [head]: child };
}

/** Immutable update of one field by its dotted path, e.g. persons.1.first_name. */
export function withFieldValue(
  form: HajjRegistrationForm,
  path: string,
  value: unknown,
): HajjRegistrationForm {
  return setAtPath(
    form as unknown as PathContainer,
    path.split('.'),
    value,
  ) as unknown as HajjRegistrationForm;
}

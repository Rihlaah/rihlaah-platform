import {
  type HajjPhotoField,
  parseStoredPhotosFailed,
  unsentPhotosOf,
  withoutPhotoFailed,
} from '@/lib/hajj-photo/unsent-photos';
import { isOwnDraftDocumentPath } from '@/lib/services/hajj-registration/draft-paths';

import {
  answersPayload,
  EMPTY_ANSWERS,
  type HajjFormAnswers,
  parseStoredAnswers,
} from './registration-form-answers';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { HajjCustomQuestion } from '@/lib/types/hajj';
import type { HajjSeasonFeatures } from '@/lib/types/hajj-season-features';
import type { HajjGender } from '@/lib/validations/hajj-registration.schema';

// Card #683 (round 2): the state of the short registration form in guide step 1 and how it becomes
// the API payload. Pure: the hooks keep it in React state and in localStorage (typed data and the
// upload paths only, never files).

const FORM_VERSION = 2;
const DRAFT_REUSE_HOURS = 23;
const MILLISECONDS_PER_HOUR = 3_600_000;

export interface HajjDraftRef {
  id: string;
  token: string;
  createdAt: number;
}

export interface HajjRegistrationForm {
  version: typeof FORM_VERSION;
  first_name: string;
  last_name: string;
  gender: HajjGender | '';
  email: string;
  phone: string;
  passport_number: string;
  companion_count: number;
  passport_path: string | null;
  photo_path: string | null;
  /** Photos whose upload failed for a technical reason; the form may be sent without them. */
  photos_failed: HajjPhotoField[];
  consent: boolean;
  draft: HajjDraftRef | null;
  // Card #763: answers of the optional season features.
  answers: HajjFormAnswers;
}

export type HajjTextField = 'first_name' | 'last_name' | 'email' | 'phone' | 'passport_number';
export type HajjDocumentField = HajjPhotoField;
export type EditableField = Exclude<
  keyof HajjRegistrationForm,
  'version' | 'draft' | 'answers' | 'photos_failed' | HajjDocumentField
>;

const TEXT_FIELDS: HajjTextField[] = [
  'first_name',
  'last_name',
  'email',
  'phone',
  'passport_number',
];

export function hajjRegistrationStorageKey(orgSlug: string, seasonSlug: string): string {
  return `rihlaah-hajj-aanmelding-${orgSlug}-${seasonSlug}`;
}

export function createEmptyForm(): HajjRegistrationForm {
  return {
    version: FORM_VERSION,
    first_name: '',
    last_name: '',
    gender: '',
    email: '',
    phone: '',
    passport_number: '',
    companion_count: 0,
    passport_path: null,
    photo_path: null,
    photos_failed: [],
    consent: false,
    draft: null,
    answers: EMPTY_ANSWERS,
  };
}

export function withField<Field extends EditableField>(
  form: HajjRegistrationForm,
  field: Field,
  value: HajjRegistrationForm[Field],
): HajjRegistrationForm {
  return { ...form, [field]: value };
}

/** Changes one answer of an optional season feature. */
export function withAnswer<Key extends keyof HajjFormAnswers>(
  form: HajjRegistrationForm,
  key: Key,
  value: HajjFormAnswers[Key],
): HajjRegistrationForm {
  return { ...form, answers: { ...form.answers, [key]: value } };
}

/**
 * The form as the visitor sees it. The first registration from a device is for the visitor until
 * they say otherwise; for a further person the choice is theirs to make.
 */
export function withRegisteredForDefault(
  form: HajjRegistrationForm,
  isAnother: boolean,
): HajjRegistrationForm {
  return isAnother || form.answers.registered_for
    ? form
    : withAnswer(form, 'registered_for', 'self');
}

/** A whole number from 0 up to the season's maximum. */
export function clampCompanionCount(value: number, maximum: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(Math.max(Math.trunc(value), 0), maximum);
}

export function documentFieldOf(kind: NusukPhotoKind): HajjDocumentField {
  return kind === 'passport' ? 'passport_path' : 'photo_path';
}

/** Stores the path the upload route returned on the pasfoto or the passport. */
export function withDocumentPath(
  form: HajjRegistrationForm,
  kind: NusukPhotoKind,
  path: string | null,
): HajjRegistrationForm {
  const field = documentFieldOf(kind);
  const next = { ...form, [field]: path };
  return path ? withoutPhotoFailed(next, field) : next;
}

export function hasDocuments(form: HajjRegistrationForm): boolean {
  return !!(form.passport_path || form.photo_path);
}

/** Uploads belong to one draft: a new draft means both photos must be added again. */
export function withoutDocuments(form: HajjRegistrationForm): HajjRegistrationForm {
  return { ...form, draft: null, passport_path: null, photo_path: null };
}

function isInOwnDraft(form: HajjRegistrationForm, kind: NusukPhotoKind): boolean {
  const path = form[documentFieldOf(kind)];
  return !path || (!!form.draft && isOwnDraftDocumentPath(path, form.draft.id, kind));
}

/**
 * Drops a photo whose path is not in the form's own draft, so the visitor adds it again. Uploads
 * that raced each other could leave such a path behind (also in localStorage); the server refuses it.
 */
export function withOnlyOwnDraftDocuments(form: HajjRegistrationForm): HajjRegistrationForm {
  const keepsPassport = isInOwnDraft(form, 'passport');
  const keepsPhoto = isInOwnDraft(form, 'pasfoto');
  if (keepsPassport && keepsPhoto) {
    return form;
  }
  return {
    ...form,
    passport_path: keepsPassport ? form.passport_path : null,
    photo_path: keepsPhoto ? form.photo_path : null,
  };
}

/** Drops the photos the server refused, so their errors show and the visitor adds them again. */
export function withoutRefusedDocuments(
  form: HajjRegistrationForm,
  refusedFields: readonly string[],
): HajjRegistrationForm {
  const isRefused = (field: HajjDocumentField) => refusedFields.includes(field);
  return {
    ...form,
    passport_path: isRefused('passport_path') ? null : form.passport_path,
    photo_path: isRefused('photo_path') ? null : form.photo_path,
  };
}

export function isDraftReusable(draft: HajjDraftRef | null, now: number = Date.now()): boolean {
  return !!draft && now - draft.createdAt < DRAFT_REUSE_HOURS * MILLISECONDS_PER_HOUR;
}

/** The body of POST registrations. The draft only travels with a photo. */
export function toRegistrationPayload(
  form: HajjRegistrationForm,
  honeypot: string,
  asked: { features?: HajjSeasonFeatures; customQuestions?: readonly HajjCustomQuestion[] } = {},
) {
  const usesDraft = hasDocuments(form);
  const unsent = unsentPhotosOf(form);
  return {
    first_name: form.first_name,
    last_name: form.last_name,
    gender: form.gender,
    email: form.email,
    phone: form.phone,
    passport_number: form.passport_number,
    companion_count: form.companion_count,
    passport_path: form.passport_path,
    photo_path: form.photo_path,
    ...(unsent.length ? { photos_failed: unsent } : {}),
    consent: form.consent,
    draft_id: usesDraft ? (form.draft?.id ?? null) : null,
    draft_token: usesDraft ? (form.draft?.token ?? null) : null,
    website: honeypot,
    ...answersPayload(form.answers, asked.features, asked.customQuestions),
  };
}

function isStoredDraft(value: unknown): value is HajjDraftRef | null {
  const draft = value as Partial<HajjDraftRef> | null;
  return (
    draft === null ||
    (typeof draft?.id === 'string' &&
      typeof draft.token === 'string' &&
      typeof draft.createdAt === 'number')
  );
}

function isStoredForm(value: unknown): value is HajjRegistrationForm {
  const form = value as Record<string, unknown> | null;
  return (
    !!form &&
    form.version === FORM_VERSION &&
    TEXT_FIELDS.every((field) => typeof form[field] === 'string') &&
    (form.gender === '' || form.gender === 'male' || form.gender === 'female') &&
    Number.isInteger(form.companion_count) &&
    typeof form.consent === 'boolean' &&
    isStoredDraft(form.draft)
  );
}

function storedPath(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

/** What localStorage held, or null when it is missing, broken or from another version. */
export function parseStoredForm(raw: string | null): HajjRegistrationForm | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isStoredForm(parsed)) {
      return null;
    }
    // Only the known fields: an older or tampered entry cannot add anything to the payload.
    return {
      ...createEmptyForm(),
      ...Object.fromEntries(TEXT_FIELDS.map((field) => [field, parsed[field]])),
      gender: parsed.gender,
      companion_count: Math.max(parsed.companion_count, 0),
      passport_path: storedPath(parsed.passport_path),
      photo_path: storedPath(parsed.photo_path),
      photos_failed: parseStoredPhotosFailed(parsed.photos_failed),
      consent: parsed.consent,
      draft: parsed.draft,
      answers: parseStoredAnswers((parsed as { answers?: unknown }).answers),
    };
  } catch {
    return null;
  }
}

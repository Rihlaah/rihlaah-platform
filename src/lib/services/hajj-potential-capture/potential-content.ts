// Card #860: what the Hajj form holds while the visitor types, as the potentials API takes it.
// This folder has no framework and no imports from outside it for the browser part
// (potential-content, potential-token-store, potential-sender, potential-transport):
// demotravel.nl copies those four files and celebrityhajj.nl ports them. Change all three.

/** The answers of a registration, by the names of the registration request. */
export const POTENTIAL_FIELDS = [
  'first_name',
  'last_name',
  'gender',
  'email',
  'phone',
  'passport_number',
  'companion_count',
  'consent',
  'registered_for',
  'contact_relation',
  'contact_first_name',
  'contact_last_name',
  'nusuk_status',
  'wheelchair',
  'nationality',
  'passport_expiry_date',
  'call_me',
  'news_mail',
  'news_wa',
  'custom_answers',
] as const;

// Changed key by key (or click by click on a stepper): a save waits until the visitor pauses.
// Every other change is one choice and is saved at once.
const TYPED_FIELDS = new Set<string>([
  'first_name',
  'last_name',
  'email',
  'phone',
  'passport_number',
  'companion_count',
  'contact_relation',
  'contact_first_name',
  'contact_last_name',
  'nationality',
  'passport_expiry_date',
]);

const PHOTO_PATHS = ['photo_path', 'passport_path'] as const;
const DRAFT_KEYS = ['draft_id', 'draft_token'] as const;

export type PotentialFields = Record<string, unknown>;

export interface PotentialContent {
  fields: PotentialFields;
  photo_path?: string;
  passport_path?: string;
  /** The upload draft of the photos; only with a photo. */
  draft_id?: string;
  draft_token?: string;
  /** The honeypot. */
  website?: string;
}

function isGiven(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '';
}

function pick(source: Record<string, unknown>, names: readonly string[]): Record<string, unknown> {
  const given = names.filter((name) => isGiven(source[name])).map((name) => [name, source[name]]);
  return Object.fromEntries(given);
}

/** The body of a registration request, as far as it is filled in, as the content of a potential. */
export function potentialContentOf(registration: Record<string, unknown>): PotentialContent {
  const photos = pick(registration, PHOTO_PATHS);
  const draft = Object.keys(photos).length > 0 ? pick(registration, DRAFT_KEYS) : {};
  return {
    fields: pick(registration, POTENTIAL_FIELDS),
    ...photos,
    ...draft,
    ...pick(registration, ['website']),
  };
}

function isAnswered(answer: unknown): boolean {
  return typeof answer === 'boolean' || (typeof answer === 'string' && answer.trim() !== '');
}

/** False for a blank value and for what an untouched form already says. */
function isFilledIn(name: string, value: unknown): boolean {
  switch (typeof value) {
    case 'string':
      return value.trim() !== '' && !(name === 'registered_for' && value === 'self');
    case 'number':
      return value > 0;
    case 'boolean':
      return value;
    default:
      // An own question has no default, so "no" is an answer too.
      return Object.values(value ?? {}).some(isAnswered);
  }
}

export function hasFilledInField(fields: PotentialFields): boolean {
  return Object.entries(fields).some(([name, value]) => isFilledIn(name, value));
}

/** True when the visitor filled in anything or added a photo. */
export function hasPotentialContent(content: PotentialContent): boolean {
  return !!content.photo_path || !!content.passport_path || hasFilledInField(content.fields);
}

function isEqual(one: unknown, other: unknown): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

export function isSameContent(one: PotentialContent, other: PotentialContent | null): boolean {
  return isEqual(one, other);
}

function changedNames(before: PotentialFields, after: PotentialFields): string[] {
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...names].filter((name) => !isEqual(before[name], after[name]));
}

function hasNewCustomChoice(before: PotentialFields, after: PotentialFields): boolean {
  const answersOf = (fields: PotentialFields) => (fields.custom_answers ?? {}) as PotentialFields;
  const next = answersOf(after);
  return changedNames(answersOf(before), next).some((id) => typeof next[id] === 'boolean');
}

/** A radio, a tick or a photo, as opposed to typing. */
export function isChoice(before: PotentialContent | null, after: PotentialContent): boolean {
  const { fields = {}, ...photos } = before ?? {};
  const { fields: nextFields, ...nextPhotos } = after;
  const isChosen = (name: string) =>
    name === 'custom_answers' ? hasNewCustomChoice(fields, nextFields) : !TYPED_FIELDS.has(name);
  return !isEqual(photos, nextPhotos) || changedNames(fields, nextFields).some(isChosen);
}

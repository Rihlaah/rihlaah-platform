import { isBlankTraveller, type PackageForm, packageFormOf } from './package-form';
import { type PackageCheck, packageFormErrors } from './package-form-errors';

import type {
  HajjPackageMissingItem,
  HajjPackageOpenView,
  HajjPackagePerson,
} from '../package-types';

// Card #768: the "still missing" list. The database answers codes; a code or field this page does
// not know yet gets one general sentence, never a raw code. Client safe.

/** `copy` reads `hajj.public.package`. */
export type PackageCopy = (key: string, values?: Record<string, string | number>) => string;

export const MISSING_FIELDS = [
  'first_name',
  'last_name',
  'gender',
  'date_of_birth',
  'nationality',
  'passport_number',
  'passport_expiry_date',
  'passport_copy',
  'photo',
  'room_type',
  'street',
  'house_number',
  'postal_code',
  'city',
  'name',
  'phone',
  'relationship',
] as const;

export interface MissingLine {
  id: string;
  text: string;
  isWarning: boolean;
}

type ListedPerson = Pick<
  HajjPackagePerson,
  'id' | 'sort_order' | 'is_main_applicant' | 'first_name' | 'last_name'
>;

interface MissingInput {
  missing: HajjPackageMissingItem[];
  persons: ListedPerson[];
  copy: PackageCopy;
}

/** Not a code of the database: an address the form asks for or refuses (package-email.ts). */
const OWN_EMAIL = 'OWN_EMAIL';
/** Nor is this: a traveller of whom nothing is filled in, in one line. */
const BLANK_TRAVELLER = 'BLANK_TRAVELLER';
/** Card #764: a reported companion of whom the database knows nothing. */
const COMPANION_MISSING = 'COMPANION_MISSING';
/** Card #764: a companion beyond the number of persons of step 1. */
const COMPANION_OUTSIDE_COUNT = 'COMPANION_OUTSIDE_COUNT';
const PERSON_CODES = [
  'PERSON_FIELD_MISSING',
  'PASSPORT_NOT_VALID',
  OWN_EMAIL,
  BLANK_TRAVELLER,
  COMPANION_OUTSIDE_COUNT,
];

const SIMPLE_KEYS: Readonly<Record<string, string>> = {
  PACKAGE_MISSING: 'missing.package',
  NUSUK_REFERENCE_MISSING: 'missing.reference',
  NUSUK_CONFIRMATION_MISSING: 'missing.confirmation',
  NUSUK_ACCOUNT_EMAIL_MISSING: 'missing.nusukEmail',
};
const FIELD_KEYS: Readonly<Record<string, string>> = {
  ADDRESS_MISSING: 'missing.address',
  EMERGENCY_CONTACT_MISSING: 'missing.emergency',
};

export function personName(
  person: Pick<ListedPerson, 'first_name' | 'last_name'>,
  fallback: string,
): string {
  return [person.first_name, person.last_name].filter(Boolean).join(' ') || fallback;
}

function nameOfPerson(input: MissingInput, id: string | undefined): string | null {
  const person = input.persons.find((candidate) => candidate.id === id);
  if (!person) {
    return null;
  }
  return personName(person, input.copy('travellers.name', { number: person.sort_order }));
}

function fieldLabel(input: MissingInput, field: string | undefined): string | null {
  const isKnown = (MISSING_FIELDS as readonly string[]).includes(field ?? '');
  return isKnown ? input.copy(`missing.fields.${field}`) : null;
}

function personText(input: MissingInput, item: HajjPackageMissingItem): string | null {
  const person = nameOfPerson(input, item.person_id);
  if (!person) {
    return null;
  }
  if (item.code === BLANK_TRAVELLER) {
    return input.copy('missing.blankTraveller', { person });
  }
  if (item.code === COMPANION_OUTSIDE_COUNT) {
    return input.copy('missing.outsideCount', { person });
  }
  if (item.code === OWN_EMAIL) {
    return input.copy('missing.ownEmail', { person });
  }
  if (item.code === 'PASSPORT_NOT_VALID') {
    return input.copy('missing.passportNotValid', { person });
  }
  const field = fieldLabel(input, item.field);
  return field ? input.copy('missing.person', { person, field }) : null;
}

function knownText(input: MissingInput, item: HajjPackageMissingItem): string | null {
  if (item.code === COMPANION_MISSING && item.sort_order) {
    const person = input.copy('travellers.name', { number: item.sort_order });
    return input.copy('missing.blankTraveller', { person });
  }
  if (Object.hasOwn(SIMPLE_KEYS, item.code)) {
    return input.copy(SIMPLE_KEYS[item.code]!);
  }
  if (Object.hasOwn(FIELD_KEYS, item.code)) {
    const field = fieldLabel(input, item.field);
    return field ? input.copy(FIELD_KEYS[item.code]!, { field }) : null;
  }
  return PERSON_CODES.includes(item.code) ? personText(input, item) : null;
}

export function missingLines(input: MissingInput): MissingLine[] {
  return input.missing.map((item, index) => ({
    id: `${index}-${item.code}`,
    text: knownText(input, item) ?? input.copy('missing.unknown'),
    isWarning: item.code === 'PASSPORT_NOT_VALID',
  }));
}

const travellerIdOf = (traveller: PackageForm['companions'][number]) =>
  traveller.id ?? traveller.key;

/** The main applicant, and the travellers as they stand in the form. */
function personsInForm(view: HajjPackageOpenView, form: PackageForm): ListedPerson[] {
  const travellers = form.companions.map((traveller, index) => ({
    id: travellerIdOf(traveller),
    sort_order: index + 1,
    is_main_applicant: false,
    first_name: traveller.first_name,
    last_name: traveller.last_name,
  }));
  return [...view.persons.filter((person) => person.is_main_applicant), ...travellers];
}

const REFUSED_CODES: Readonly<Record<string, string>> = {
  nusuk_reference: 'NUSUK_REFERENCE_MISSING',
  'main_applicant.nusuk_account_email': 'NUSUK_ACCOUNT_EMAIL_MISSING',
};

/** A field that "save" would refuse, in the codes of the database. */
function refusedItem(path: string, { view, form }: PackageCheck): HajjPackageMissingItem {
  if (Object.hasOwn(REFUSED_CODES, path)) {
    return { code: REFUSED_CODES[path]! };
  }
  const [part, ...rest] = path.split('.');
  const field = rest.at(-1);
  if (part === 'companions' && form.companions[Number(rest[0])]) {
    const person_id = travellerIdOf(form.companions[Number(rest[0])]!);
    if (isBlankTraveller(form.companions[Number(rest[0])]!)) {
      return { code: BLANK_TRAVELLER, person_id };
    }
    return field === 'email'
      ? { code: OWN_EMAIL, person_id }
      : { code: 'PERSON_FIELD_MISSING', person_id, field };
  }
  if (part === 'main_applicant') {
    const person_id = view.persons.find((person) => person.is_main_applicant)?.id;
    return { code: 'PERSON_FIELD_MISSING', person_id, field };
  }
  return { code: part === 'address' ? 'ADDRESS_MISSING' : 'EMERGENCY_CONTACT_MISSING', field };
}

const keyOf = (item: HajjPackageMissingItem) =>
  [item.code, item.person_id ?? '', item.field ?? ''].join('|');

/**
 * What is still needed for the form as it stands: what the database missed at the last save, and
 * what "save" would refuse now, each once. The form judges an empty place itself, and says in its
 * own words which companions are not taken along.
 */
export function neededItems(check: PackageCheck) {
  const { view, form } = check;
  const reported = view.missing.filter(
    ({ code }) => code !== COMPANION_MISSING && code !== COMPANION_OUTSIDE_COUNT,
  );
  const known = new Set(reported.map(keyOf));
  const refused = Object.keys(packageFormErrors(check))
    .map((path) => refusedItem(path, check))
    .filter((item) => !known.has(keyOf(item)) && known.add(keyOf(item)));
  return { items: [...reported, ...refused], persons: personsInForm(view, form) };
}

export function neededLines(check: PackageCheck): MissingLine[] {
  const { items, persons } = neededItems(check);
  return missingLines({ missing: items, persons, copy: check.copy });
}

/** Card #764: the saved companions that are not taken along, one line each. */
export function outsideCountLines(view: HajjPackageOpenView, copy: PackageCopy): MissingLine[] {
  const missing = view.missing.filter(({ code }) => code === COMPANION_OUTSIDE_COUNT);
  return missingLines({ missing, persons: view.persons, copy }).map((line) => ({
    ...line,
    id: `outside-${line.id}`,
  }));
}

/** Card #764: nothing is needed any more for the traveller at this place of the form. */
export function isTravellerComplete(check: PackageCheck, index: number): boolean {
  const { view, form } = check;
  const traveller = form.companions[index]!;
  const isSaved = view.persons.some((person) => person.id === traveller.id);
  const isMissing = view.missing.some(({ person_id: id }) => id === traveller.id);
  const prefix = `companions.${index}.`;
  const isRefused = Object.keys(packageFormErrors(check)).some((path) => path.startsWith(prefix));
  return isSaved && !isMissing && !isRefused;
}

/** Whether the form holds nothing the database has not seen. */
export function isAsSaved(view: HajjPackageOpenView, form: PackageForm): boolean {
  return JSON.stringify(form) === JSON.stringify(packageFormOf(view));
}

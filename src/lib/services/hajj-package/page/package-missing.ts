import { mainAddressesOf, travellerEmailProblems } from './package-email';
import { packageFormOf } from './package-form';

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

interface MissingInput {
  missing: HajjPackageMissingItem[];
  persons: HajjPackagePerson[];
  organization: string;
  copy: PackageCopy;
}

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

export function personName(person: HajjPackagePerson, fallback: string): string {
  return [person.first_name, person.last_name].filter(Boolean).join(' ') || fallback;
}

function nameOfPerson(input: MissingInput, id: string | undefined): string | null {
  const person = input.persons.find((candidate) => candidate.id === id);
  if (!person) {
    return null;
  }
  const travellers = input.persons.filter((candidate) => !candidate.is_main_applicant);
  const number = travellers.indexOf(person) + 1;
  return personName(person, input.copy('travellers.name', { number }));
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
  if (item.code === 'PASSPORT_NOT_VALID') {
    return input.copy('missing.passportNotValid', { person });
  }
  const field = fieldLabel(input, item.field);
  return field ? input.copy('missing.person', { person, field }) : null;
}

function knownText(input: MissingInput, item: HajjPackageMissingItem): string | null {
  if (Object.hasOwn(SIMPLE_KEYS, item.code)) {
    return input.copy(SIMPLE_KEYS[item.code]!);
  }
  if (Object.hasOwn(FIELD_KEYS, item.code)) {
    const field = fieldLabel(input, item.field);
    return field ? input.copy(FIELD_KEYS[item.code]!, { field }) : null;
  }
  const isPersonCode = ['PERSON_FIELD_MISSING', 'PASSPORT_NOT_VALID'].includes(item.code);
  return isPersonCode ? personText(input, item) : null;
}

export function missingLines(input: MissingInput): MissingLine[] {
  return input.missing.map((item, index) => ({
    id: `${index}-${item.code}`,
    text:
      knownText(input, item) ?? input.copy('missing.unknown', { organization: input.organization }),
    isWarning: item.code === 'PASSPORT_NOT_VALID',
  }));
}

/**
 * The travellers whose stored address the form would refuse at the next save. The database does not
 * know that rule, so its list alone could say "complete" while saving is refused.
 */
export function addressLines(view: HajjPackageOpenView, copy: PackageCopy): MissingLine[] {
  const form = packageFormOf(view);
  const problems = travellerEmailProblems(form, mainAddressesOf(view));
  return form.companions.flatMap((traveller, index) => {
    const path = `companions.${index}.email`;
    const person = view.persons.find(({ id }) => id === traveller.id);
    if (!problems[path] || !person) {
      return [];
    }
    const name = personName(person, copy('travellers.name', { number: index + 1 }));
    return [{ id: path, text: copy('missing.ownEmail', { person: name }), isWarning: false }];
  });
}

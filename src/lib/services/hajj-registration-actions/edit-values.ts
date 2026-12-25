import type {
  HajjDetailPerson,
  HajjRegistrationDetail,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #770: the registration as the organiser's form holds it: text everywhere, "" for "not filled
// in". `toEditValues` gives the shape the save route reads (`edit-schema`).

export interface HajjEditPerson {
  /** Keeps the form's list stable; the server ignores it. */
  key: string;
  /** Null for a traveller who is not stored yet. */
  id: string | null;
  isMainApplicant: boolean;
  personType: 'adult' | 'child';
  relationship: string;
  firstName: string;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  nationality: string;
  email: string;
  phone: string;
  nusukAccountEmail: string;
  passportNumber: string;
  passportExpiryDate: string;
  roomType: string;
}

export type HajjEditSection = 'contact' | 'address' | 'emergency';

export interface HajjEditValues {
  contact: Record<string, string>;
  address: Record<string, string>;
  emergency: Record<string, string>;
  packageId: string;
  /** The persons of step 1 (card #830). */
  reportedPersonCount: string;
  roomType: string;
  nusukReference: string;
  persons: HajjEditPerson[];
  /** The customer's last save as it was when these values were read; sent back with the save. */
  customerUpdatedAt: string | null;
}

function texts(source: object): Record<string, string> {
  return Object.fromEntries(
    Object.entries(source).map(([key, value]) => [key, typeof value === 'string' ? value : '']),
  );
}

const OPTIONAL_TEXTS = [
  'relationship',
  'gender',
  'dateOfBirth',
  'nationality',
  'email',
  'phone',
  'nusukAccountEmail',
  'passportNumber',
  'passportExpiryDate',
  'roomType',
] as const;

type OptionalTexts = Record<(typeof OPTIONAL_TEXTS)[number], string>;

function optionalTexts(person: Partial<HajjDetailPerson>): OptionalTexts {
  return Object.fromEntries(
    OPTIONAL_TEXTS.map((name) => [name, person[name] ?? '']),
  ) as OptionalTexts;
}

function editPerson(person: HajjDetailPerson): HajjEditPerson {
  return {
    ...optionalTexts(person),
    key: person.id,
    id: person.id,
    isMainApplicant: person.isMainApplicant,
    personType: person.personType,
    firstName: person.firstName,
    lastName: person.lastName,
  };
}

export function toEditValues(registration: HajjRegistrationDetail): HajjEditValues {
  return {
    contact: texts(registration.contact),
    address: texts(registration.address),
    emergency: texts(registration.emergency),
    packageId: registration.packageId ?? '',
    reportedPersonCount: String(registration.reportedPersonCount ?? ''),
    roomType: registration.roomType ?? '',
    nusukReference: registration.nusukReference ?? '',
    persons: registration.persons.map(editPerson),
    customerUpdatedAt: registration.customerUpdatedAt,
  };
}

export function newTraveller(key: string): HajjEditPerson {
  return {
    ...optionalTexts({}),
    key,
    id: null,
    isMainApplicant: false,
    personType: 'adult',
    firstName: '',
    lastName: '',
  };
}

/** Choosing another package drops the room types it does not offer. */
export function withPackage(
  values: HajjEditValues,
  packageId: string,
  offered: readonly string[],
): HajjEditValues {
  const keep = (roomType: string) => (offered.includes(roomType) ? roomType : '');
  return {
    ...values,
    packageId,
    roomType: keep(values.roomType),
    persons: values.persons.map((person) => ({ ...person, roomType: keep(person.roomType) })),
  };
}

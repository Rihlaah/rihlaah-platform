import type {
  HajjPackageOpenView,
  HajjPackagePerson,
  HajjPackageRegistrationView,
} from '../package-types';

// Card #768: what the fields of the package page hold. Every field is a string (blank = nothing),
// named as in the body of "save", so that a path such as "companions.0.first_name" is the field,
// its error and its place in the body alike. Client safe.

export const ADDRESS_FIELDS = [
  'street',
  'house_number',
  'postal_code',
  'city',
  'country_code',
] as const;
export const EMERGENCY_FIELDS = ['name', 'phone', 'relationship'] as const;
const PERSON_FIELDS = ['date_of_birth', 'nationality', 'passport_expiry_date'] as const;
const TRAVELLER_FIELDS = [
  'first_name',
  'last_name',
  'gender',
  'passport_number',
  'email',
  'phone',
  'relationship',
] as const;
const DEFAULT_COUNTRY = 'NL';

type Fields<Names extends readonly string[]> = Record<Names[number], string>;

export interface PackagePersonFields extends Fields<typeof PERSON_FIELDS> {
  room_type: string;
  /** References of files sent during this visit; blank keeps what the server has. */
  passport_path: string;
  photo_path: string;
}

export interface PackageMainFields extends PackagePersonFields {
  passport_number: string;
  nusuk_account_email: string;
}

export interface PackageTravellerFields
  extends PackagePersonFields, Fields<typeof TRAVELLER_FIELDS> {
  /** Stable key in the list, and the folder of a new traveller's files. */
  key: string;
  id?: string;
  person_type: string;
  /** The server holds a file of this traveller. */
  has_files: boolean;
  /** Card #772: an adult without an address of their own, linked to the main applicant. */
  no_email: boolean;
}

export interface PackageForm {
  room_per_person: boolean;
  room_type: string;
  nusuk_reference: string;
  nusuk_confirmation_path: string;
  main_applicant: PackageMainFields;
  address: Fields<typeof ADDRESS_FIELDS>;
  emergency: Fields<typeof EMERGENCY_FIELDS>;
  companions: PackageTravellerFields[];
}

function textsOf<Name extends string>(
  source: Partial<Record<Name, string | null>>,
  names: readonly Name[],
): Record<Name, string> {
  return Object.fromEntries(names.map((name) => [name, source[name] ?? ''])) as Record<
    Name,
    string
  >;
}

function personFields(person: Partial<HajjPackagePerson>): PackagePersonFields {
  return {
    ...textsOf(person, PERSON_FIELDS),
    room_type: person.room_type ?? '',
    passport_path: '',
    photo_path: '',
  };
}

function travellerFields(
  person: HajjPackagePerson,
  isSavedBefore: boolean,
): PackageTravellerFields {
  const isAdult = person.person_type === 'adult';
  return {
    ...personFields(person),
    ...textsOf(person, TRAVELLER_FIELDS),
    key: person.id,
    id: person.id,
    person_type: isAdult ? 'adult' : 'child',
    // Saved without an address in this form: that was the choice then.
    no_email: isSavedBefore && isAdult && Boolean(person.first_name) && !person.email,
    has_files: person.has_passport_copy || person.has_photo,
  };
}

/** A new traveller starts blank: no contact details are taken over from the main applicant. */
export function newTraveller(key: string): PackageTravellerFields {
  return {
    ...personFields({}),
    ...textsOf({}, TRAVELLER_FIELDS),
    key,
    person_type: 'adult',
    no_email: false,
    has_files: false,
  };
}

/** Whether the customer saved step 2 before, handed in or not. */
export function hasSavedDetails(registration: HajjPackageRegistrationView): boolean {
  const { details_submitted_at, customer_updated_at, package_reported_at } = registration;
  if (details_submitted_at) {
    return true;
  }
  return Boolean(
    customer_updated_at &&
    package_reported_at &&
    Date.parse(customer_updated_at) > Date.parse(package_reported_at),
  );
}

/** Nothing is known of this traveller yet. */
export function isBlankTraveller(traveller: PackageTravellerFields): boolean {
  const {
    key: _key,
    id: _id,
    person_type: _type,
    no_email: _choice,
    room_type: _room,
    has_files: hasFiles,
    ...fields
  } = traveller;
  return !hasFiles && Object.values(fields).every((value) => !value.trim());
}

/** Card #764: the number of step 1 decides how many travellers come along. */
export function companionCountOf({ reported_person_count: persons }: HajjPackageRegistrationView) {
  return Math.max((persons ?? 1) - 1, 0);
}

/** One place per reported companion, filled with whoever is stored there. */
function companionPlaces({ registration, persons }: HajjPackageOpenView): PackageTravellerFields[] {
  const isSavedBefore = hasSavedDetails(registration);
  return Array.from({ length: companionCountOf(registration) }, (_, index) => {
    const place = index + 1;
    const stored = persons.find(
      (person) => !person.is_main_applicant && person.sort_order === place,
    );
    return stored ? travellerFields(stored, isSavedBefore) : newTraveller(`reported-${place}`);
  });
}

export function packageFormOf(view: HajjPackageOpenView): PackageForm {
  const { registration, persons } = view;
  const main = persons.find((person) => person.is_main_applicant);
  const address = textsOf(registration.address, ADDRESS_FIELDS);
  return {
    room_per_person: persons.some((person) => person.room_type),
    room_type: registration.room_type ?? '',
    nusuk_reference: registration.nusuk_reference ?? '',
    nusuk_confirmation_path: '',
    main_applicant: {
      ...personFields(main ?? {}),
      passport_number: main?.passport_number ?? '',
      nusuk_account_email: main?.nusuk_account_email ?? '',
    },
    address: { ...address, country_code: address.country_code || DEFAULT_COUNTRY },
    emergency: textsOf(registration.emergency, EMERGENCY_FIELDS),
    companions: companionPlaces(view),
  };
}

type Node = Record<string, unknown>;

export function readField(form: PackageForm, path: string): string {
  const value = path
    .split('.')
    .reduce<unknown>((node, key) => (node as Node | undefined)?.[key], form);
  return typeof value === 'string' ? value : '';
}

function written(node: unknown, [key, ...rest]: string[], value: unknown): unknown {
  const next = rest.length ? written((node as Node)[key!], rest, value) : value;
  return Array.isArray(node)
    ? node.map((item, index) => (String(index) === key ? next : item))
    : { ...(node as Node), [key!]: next };
}

/** A copy of the form with one field changed. A child has no "no own address" choice. */
export function writeField(form: PackageForm, path: string, value: string): PackageForm {
  const keys = path.split('.');
  const next = written(form, keys, value) as PackageForm;
  const isNowChild = keys.at(-1) === 'person_type' && value === 'child';
  return isNowChild
    ? (written(next, [...keys.slice(0, -1), 'no_email'], false) as PackageForm)
    : next;
}

/** Choosing "no own e-mail address" empties the field. */
export function setNoEmail(form: PackageForm, index: number, isChosen: boolean): PackageForm {
  return {
    ...form,
    companions: form.companions.map((traveller, position) =>
      position === index
        ? { ...traveller, no_email: isChosen, email: isChosen ? '' : traveller.email }
        : traveller,
    ),
  };
}

function withRoomTypes(form: PackageForm, roomOf: (current: string) => string): PackageForm {
  return {
    ...form,
    main_applicant: { ...form.main_applicant, room_type: roomOf(form.main_applicant.room_type) },
    companions: form.companions.map((traveller) => ({
      ...traveller,
      room_type: roomOf(traveller.room_type),
    })),
  };
}

export function setRoomPerPerson(form: PackageForm, perPerson: boolean): PackageForm {
  if (perPerson) {
    const filled = withRoomTypes(form, (current) => current || form.room_type);
    return { ...filled, room_per_person: true };
  }
  const roomType = form.room_type || form.main_applicant.room_type;
  return { ...form, room_per_person: false, room_type: roomType };
}

function mainBody(form: PackageForm) {
  const roomType = form.room_per_person ? form.main_applicant.room_type || null : null;
  return { ...form.main_applicant, room_type: roomType };
}

function travellerBody(traveller: PackageTravellerFields, perPerson: boolean) {
  const { key: _key, no_email: isLinked, has_files: _files, ...fields } = traveller;
  return {
    ...fields,
    email: isLinked ? null : fields.email,
    relationship: fields.relationship || null,
    room_type: perPerson ? fields.room_type || null : null,
  };
}

/** Kept for later: the places at the end that are still blank are not sent. */
function filledPlaces(companions: PackageTravellerFields[]): PackageTravellerFields[] {
  const last = companions.findLastIndex((traveller) => !isBlankTraveller(traveller));
  return companions.slice(0, last + 1);
}

/**
 * The body of "save"; the schema of the route says whether it is complete enough. The place of a
 * traveller in the body is their place in the form.
 */
export function packageSaveBody(form: PackageForm, token: string, submit = true) {
  const { room_per_person: perPerson, ...fields } = form;
  const companions = submit ? form.companions : filledPlaces(form.companions);
  return {
    ...fields,
    token,
    submit,
    room_type: perPerson ? null : form.room_type || null,
    main_applicant: mainBody(form),
    companions: companions.map((traveller) => travellerBody(traveller, perPerson)),
  };
}

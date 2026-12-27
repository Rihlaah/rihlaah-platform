import { describe, expect, it } from 'vitest';

import {
  hasSavedDetails,
  isBlankTraveller,
  newTraveller,
  type PackageForm,
  packageFormOf,
  packageSaveBody,
  readField,
  setNoEmail,
  setRoomPerPerson,
  writeField,
} from '@/lib/services/hajj-package/page/package-form';
import { createHajjPackageSaveSchema } from '@/lib/validations/hajj-package-save.schema';

import {
  CHILD_PERSON_ID,
  openRegistration,
  PACKAGE_ID,
  PACKAGE_TOKEN,
  packagePerson,
} from '../../../../stubs/hajj-package';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

// Card #768: what the fields of the package page hold, and the body "save" sends from them.

const CHILD = packagePerson({
  id: CHILD_PERSON_ID,
  sort_order: 1,
  is_main_applicant: false,
  person_type: 'child',
  relationship: 'child',
  first_name: 'Maryam',
  email: null,
  phone: null,
  passport_number: 'NC999999',
});

const SUBMITTED_AT = '2026-12-26T10:00:00+00:00';
const REPORTED = 3;

function view(overrides: Parameters<typeof openRegistration>[0] = {}): HajjPackageOpenView {
  const state = openRegistration(overrides);
  return {
    state: 'open',
    registration: state.registration,
    persons: state.persons,
    packages: state.packages,
    missing: state.missing ?? [],
    season: { slug: 'hadj-2027', label: 'Hadj 2027', expected_start_date: null, max_persons: 4 },
    organization: { name: 'Acme Reizen', email: null, phone: null },
  };
}

function filledForm(): PackageForm {
  return packageFormOf(
    view({
      registration: { package_id: PACKAGE_ID, room_type: '2-persoons', reported_person_count: 2 },
      persons: [packagePerson(), CHILD],
    }),
  );
}

describe('the form of a stored registration', () => {
  it('shows stored values and leaves unknown ones blank', () => {
    const form = filledForm();

    expect(form.room_type).toBe('2-persoons');
    expect(form.nusuk_reference).toBe('');
    expect(form.main_applicant.date_of_birth).toBe('');
    expect(form.address.country_code).toBe('NL');
    expect(form.companions).toHaveLength(1);
    expect(form.companions[0]).toMatchObject({
      key: CHILD_PERSON_ID,
      id: CHILD_PERSON_ID,
      person_type: 'child',
      first_name: 'Maryam',
      passport_number: 'NC999999',
    });
  });

  it('never gives a traveller the e-mail address or phone of the main applicant', () => {
    const [child] = filledForm().companions;

    expect(child?.email).toBe('');
    expect(child?.phone).toBe('');
    expect(newTraveller('new-1').email).toBe('');
    expect(newTraveller('new-1').phone).toBe('');
  });

  it('asks the room per person when a person already has one', () => {
    expect(filledForm().room_per_person).toBe(false);
    expect(
      packageFormOf(view({ persons: [packagePerson({ room_type: '4-persoons' })] }))
        .room_per_person,
    ).toBe(true);
  });
});

describe('reading and writing a field by its path', () => {
  it('reaches nested and numbered fields without changing the old form', () => {
    const form = filledForm();

    const next = writeField(
      writeField(form, 'companions.0.last_name', 'Haddad'),
      'address.city',
      'Utrecht',
    );

    expect(readField(next, 'companions.0.last_name')).toBe('Haddad');
    expect(readField(next, 'address.city')).toBe('Utrecht');
    expect(readField(form, 'address.city')).toBe('');
    expect(readField(form, 'companions.0.last_name')).toBe('El Amrani');
    expect(Array.isArray(next.companions)).toBe(true);
  });

  it('reads nothing for a path that is not there', () => {
    expect(readField(filledForm(), 'companions.5.first_name')).toBe('');
  });
});

describe('the room types', () => {
  it('starts every person at the common room type when it is asked per person', () => {
    const next = setRoomPerPerson(filledForm(), true);

    expect(next.main_applicant.room_type).toBe('2-persoons');
    expect(next.companions[0]?.room_type).toBe('2-persoons');
  });

  it('takes the main applicant’s room type back as the common one', () => {
    const perPerson = writeField(
      writeField(setRoomPerPerson(filledForm(), true), 'room_type', ''),
      'main_applicant.room_type',
      '4-persoons',
    );

    expect(setRoomPerPerson(perPerson, false).room_type).toBe('4-persoons');
  });
});

describe('the body of "save"', () => {
  it('sends one room type for everyone', () => {
    const body = packageSaveBody(filledForm(), PACKAGE_TOKEN);

    expect(body).toMatchObject({
      token: PACKAGE_TOKEN,
      submit: true,
      room_type: '2-persoons',
      main_applicant: { room_type: null },
      companions: [{ id: CHILD_PERSON_ID, room_type: null, relationship: 'child' }],
    });
    expect(body).not.toHaveProperty('package_id');
    expect(body.companions[0]).not.toHaveProperty('key');
  });

  it('sends a room type per person when asked per person', () => {
    const body = packageSaveBody(setRoomPerPerson(filledForm(), true), PACKAGE_TOKEN);

    expect(body.room_type).toBeNull();
    expect(body.main_applicant.room_type).toBe('2-persoons');
    expect(body.companions[0]?.room_type).toBe('2-persoons');
  });

  it('sends no id and no empty choices for a new traveller', () => {
    const form = { ...filledForm(), companions: [newTraveller('new-1')] };

    const [traveller] = packageSaveBody(form, PACKAGE_TOKEN).companions;

    expect(JSON.parse(JSON.stringify(traveller))).not.toHaveProperty('id');
    expect(traveller?.relationship).toBeNull();
    expect(traveller?.room_type).toBeNull();
  });

  it('is accepted by the schema of the route once the required fields are filled', () => {
    const schema = createHajjPackageSaveSchema((key) => key);

    expect(schema.safeParse(packageSaveBody(filledForm(), PACKAGE_TOKEN)).success).toBe(true);
    expect(
      schema.safeParse(
        packageSaveBody({ ...filledForm(), companions: [newTraveller('n')] }, PACKAGE_TOKEN),
      ).success,
    ).toBe(false);
  });
});

// Card #772: a traveller without an address of their own is linked to the main applicant.
function adultForm(details_submitted_at: string | null, email: string | null): PackageForm {
  const adult = { ...CHILD, person_type: 'adult' as const, relationship: 'partner', email };
  return packageFormOf(
    view({
      registration: { details_submitted_at, reported_person_count: 2 },
      persons: [packagePerson(), adult],
    }),
  );
}

describe('the "no own e-mail address" choice', () => {
  it.each([
    ['a stored adult without an address once the form was saved', SUBMITTED_AT, null, true],
    ['a stored adult before that', null, null, false],
    ['a stored adult with an address', SUBMITTED_AT, 'a@example.test', false],
  ] as const)('is set for %s', (_label, submittedAt, email, expected) => {
    expect(adultForm(submittedAt, email).companions[0]?.no_email).toBe(expected);
  });

  it('is off for a child and for a new traveller', () => {
    const form = packageFormOf(
      view({
        registration: { details_submitted_at: SUBMITTED_AT, reported_person_count: 2 },
        persons: [packagePerson(), CHILD],
      }),
    );

    expect(form.companions[0]?.no_email).toBe(false);
    expect(newTraveller('n').no_email).toBe(false);
  });

  it('empties the address when chosen, and keeps it otherwise', () => {
    const form = adultForm(null, 'a@example.test');

    expect(setNoEmail(form, 0, true).companions[0]).toMatchObject({ no_email: true, email: '' });
    expect(setNoEmail(form, 0, false).companions[0]).toMatchObject({ email: 'a@example.test' });
  });

  it('is forgotten when the traveller becomes a child', () => {
    const child = writeField(adultForm(SUBMITTED_AT, null), 'companions.0.person_type', 'child');

    expect(child.companions[0]).toMatchObject({ person_type: 'child', no_email: false });
    expect(writeField(child, 'companions.0.person_type', 'adult').companions[0]?.no_email).toBe(
      false,
    );
  });

  it('sends no address for that traveller, and never the choice itself', () => {
    const [traveller] = packageSaveBody(adultForm(SUBMITTED_AT, null), PACKAGE_TOKEN).companions;

    expect(traveller?.email).toBeNull();
    expect(traveller).not.toHaveProperty('no_email');
  });
});

// Cards #830 and #764: the number of persons of step 1 decides the places.
describe('the places for the persons of step 1', () => {
  const formOf = (registration: NonNullable<Parameters<typeof view>[0]>['registration']) =>
    packageFormOf(view({ registration, persons: [packagePerson(), CHILD] }));

  it.each([
    ['fill up to the reported number', { reported_person_count: REPORTED }, 2],
    ['are none for someone who travels alone', { reported_person_count: 1 }, 0],
    [
      'follow the number after the details were handed in',
      { reported_person_count: REPORTED, details_submitted_at: SUBMITTED_AT },
      2,
    ],
  ])('%s', (_label, registration, expected) => {
    expect(formOf(registration).companions).toHaveLength(expected);
  });

  it('keep a stored companion at their own place', () => {
    const second = { ...CHILD, sort_order: 2 };
    const form = packageFormOf(
      view({
        registration: { reported_person_count: REPORTED },
        persons: [packagePerson(), second],
      }),
    );

    expect(form.companions.map(isBlankTraveller)).toEqual([true, false]);
  });

  it('are left out at the end while blank when keeping for later', () => {
    const childFirst = formOf({ reported_person_count: REPORTED });
    const childLast = { ...childFirst, companions: [...childFirst.companions].reverse() };

    expect(packageSaveBody(childFirst, PACKAGE_TOKEN, false).companions).toHaveLength(1);
    expect(packageSaveBody(childLast, PACKAGE_TOKEN, false).companions).toHaveLength(2);
    expect(packageSaveBody(childFirst, PACKAGE_TOKEN).companions).toHaveLength(2);
  });
});

describe('whether step 2 was saved before', () => {
  const reported = { package_reported_at: '2026-12-20T09:00:00.100000+00:00' };

  it.each([
    ['only step 1', reported, false],
    ['the same moment', { ...reported, customer_updated_at: reported.package_reported_at }, false],
    ['kept for later', { ...reported, customer_updated_at: SUBMITTED_AT }, true],
    ['handed in', { details_submitted_at: SUBMITTED_AT }, true],
  ])('%s', (_label, registration, expected) => {
    expect(hasSavedDetails(view({ registration }).registration)).toBe(expected);
  });
});

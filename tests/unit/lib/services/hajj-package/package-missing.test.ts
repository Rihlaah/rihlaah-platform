import { describe, expect, it } from 'vitest';

import { packageFormOf, writeField } from '@/lib/services/hajj-package/page/package-form';
import {
  missingLines,
  neededLines,
  personName,
} from '@/lib/services/hajj-package/page/package-missing';

import {
  CHILD_PERSON_ID,
  MAIN_PERSON_ID,
  PACKAGE_ID,
  PACKAGE_TOKEN,
  packagePerson,
} from '../../../../stubs/hajj-package';
import { openView } from '../../../../stubs/hajj-package-page';

// Card #768: the "still missing" list, written from the codes of the database.

const copy = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}${JSON.stringify(values)}` : key;

// The longest place name and reference the route stores.
const TEXT_MAX = 100;

const PERSONS = [
  packagePerson(),
  packagePerson({
    id: CHILD_PERSON_ID,
    sort_order: 1,
    is_main_applicant: false,
    first_name: null,
    last_name: null,
  }),
];

function linesOf(missing: Parameters<typeof missingLines>[0]['missing']) {
  return missingLines({ missing, persons: PERSONS, copy }).map((line) => line.text);
}

describe('the list of what is still missing', () => {
  it('names each missing part of the booking', () => {
    expect(
      linesOf([
        { code: 'PACKAGE_MISSING' },
        { code: 'NUSUK_REFERENCE_MISSING' },
        { code: 'NUSUK_CONFIRMATION_MISSING' },
        { code: 'NUSUK_ACCOUNT_EMAIL_MISSING' },
        { code: 'ADDRESS_MISSING', field: 'postal_code' },
        { code: 'EMERGENCY_CONTACT_MISSING', field: 'phone' },
      ]),
    ).toEqual([
      'missing.package',
      'missing.reference',
      'missing.confirmation',
      'missing.nusukEmail',
      'missing.address{"field":"missing.fields.postal_code"}',
      'missing.emergency{"field":"missing.fields.phone"}',
    ]);
  });

  it('says whose detail is missing, by name or by place in the list', () => {
    expect(
      linesOf([
        { code: 'PERSON_FIELD_MISSING', person_id: MAIN_PERSON_ID, field: 'photo' },
        { code: 'PERSON_FIELD_MISSING', person_id: CHILD_PERSON_ID, field: 'date_of_birth' },
      ]),
    ).toEqual([
      'missing.person{"person":"Yusuf El Amrani","field":"missing.fields.photo"}',
      'missing.person{"person":"travellers.name{\\"number\\":1}","field":"missing.fields.date_of_birth"}',
    ]);
  });

  it('marks a passport that is not valid long enough as a warning', () => {
    const [line] = missingLines({
      missing: [{ code: 'PASSPORT_NOT_VALID', person_id: MAIN_PERSON_ID }],
      persons: PERSONS,
      copy,
    });

    expect(line).toMatchObject({
      text: 'missing.passportNotValid{"person":"Yusuf El Amrani"}',
      isWarning: true,
    });
  });

  it('names a companion nothing is known of, and one beyond the reported number', () => {
    expect(
      linesOf([
        { code: 'COMPANION_MISSING', sort_order: 2 },
        { code: 'COMPANION_OUTSIDE_COUNT', person_id: CHILD_PERSON_ID },
      ]),
    ).toEqual([
      'missing.blankTraveller{"person":"travellers.name{\\"number\\":2}"}',
      'missing.outsideCount{"person":"travellers.name{\\"number\\":1}"}',
    ]);
  });

  it('has one general sentence for a code or field it does not know', () => {
    const unknown = [
      { code: 'SOMETHING_NEW' },
      { code: 'ADDRESS_MISSING', field: 'planet' },
      { code: 'PERSON_FIELD_MISSING', field: 'photo' },
    ];

    expect(linesOf(unknown)).toEqual(unknown.map(() => 'missing.unknown'));
  });

  it('gives every line its own id', () => {
    const lines = missingLines({
      missing: [{ code: 'SOMETHING' }, { code: 'SOMETHING' }],
      persons: PERSONS,
      copy,
    });

    expect(new Set(lines.map((line) => line.id)).size).toBe(2);
  });
});

describe('the name of a person on the page', () => {
  it('is the passport name', () => {
    expect(personName(PERSONS[0]!, 'Reiziger')).toBe('Yusuf El Amrani');
    expect(personName(PERSONS[1]!, 'Reiziger')).toBe('Reiziger');
  });
});

describe('what saving would refuse', () => {
  const view = openView({
    registration: { status: 'package_bought', package_id: PACKAGE_ID },
    missing: [],
  });
  const tooLong = 'x'.repeat(TEXT_MAX + 1);
  const neededAfter = (path: string, value: string) =>
    neededLines({
      view,
      form: writeField(packageFormOf(view), path, value),
      token: PACKAGE_TOKEN,
      copy,
    }).map((line) => line.text);

  it.each([
    ['nusuk_reference', tooLong, 'missing.reference'],
    ['main_applicant.nusuk_account_email', 'yusuf@', 'missing.nusukEmail'],
    [
      'main_applicant.date_of_birth',
      '2000-02-31',
      'missing.person{"person":"Yusuf El Amrani","field":"missing.fields.date_of_birth"}',
    ],
    ['address.city', tooLong, 'missing.address{"field":"missing.fields.city"}'],
    ['emergency.phone', 'abc', 'missing.emergency{"field":"missing.fields.phone"}'],
  ])('lists %s', (path, value, text) => {
    expect(neededAfter(path, value)).toEqual([text]);
  });

  it('lists nothing for a form that can be saved', () => {
    expect(neededAfter('emergency.phone', '0612345678')).toEqual([]);
  });
});

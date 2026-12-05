// Card #683: a valid public Hajj registration (two adults, a child and a baby) for the tests.

export const HAJJ_DRAFT_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
export const HAJJ_DRAFT_TOKEN = 'a'.repeat(48);

type Person = Record<string, unknown>;

function person(index: number, overrides: Person): Person {
  return {
    person_key: index,
    person_type: 'adult',
    relationship: index === 0 ? 'self' : 'partner',
    is_main_applicant: index === 0,
    first_name: `Reiziger${index}`,
    last_name: 'Testfamilie',
    gender: 'male',
    date_of_birth: '1980-01-01',
    nationality: 'NL',
    email: null,
    phone: null,
    nusuk_account_email: null,
    passport_number: `NX00${index}1234`,
    passport_expiry_date: '2032-01-01',
    passport_path: `drafts/hajj/${HAJJ_DRAFT_ID}/${index}/passport_1700000000000.jpg`,
    photo_path: `drafts/hajj/${HAJJ_DRAFT_ID}/${index}/pasfoto_1700000000000.png`,
    ...overrides,
  };
}

export function hajjFamilyPayload(overrides: Record<string, unknown> = {}) {
  return {
    contact: {
      first_name: 'Reiziger0',
      last_name: 'Testfamilie',
      email: 'hoofd@example.com',
      phone: '0612345678',
    },
    address: {
      street: 'Teststraat',
      house_number: '1',
      postal_code: '1234 AB',
      city: 'Utrecht',
      country_code: 'NL',
    },
    emergency: { name: 'Buur Test', phone: '0687654321', relationship: 'buurman' },
    persons: [
      person(0, {
        email: 'hoofd@example.com',
        phone: '0612345678',
        nusuk_account_email: 'hoofd@example.com',
      }),
      person(1, {
        gender: 'female',
        email: 'partner@example.com',
        phone: '0611111111',
        nusuk_account_email: 'partner@example.com',
      }),
      person(2, { person_type: 'child', relationship: 'child', date_of_birth: '2015-06-01' }),
      person(3, { person_type: 'baby', relationship: 'child', date_of_birth: '2026-01-01' }),
    ],
    remarks: '',
    consent: true,
    draft_id: HAJJ_DRAFT_ID,
    draft_token: HAJJ_DRAFT_TOKEN,
    website: '',
    ...overrides,
  };
}

export const HAJJ_REQUIRED_RULES = {
  maxPersons: 10,
  passportCopyRequirement: 'required',
  photoRequirement: 'required',
} as const;

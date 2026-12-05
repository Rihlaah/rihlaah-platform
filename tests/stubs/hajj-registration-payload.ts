// Card #683: a valid short public Hajj registration (the main booker and 2 co-travellers).

export const HAJJ_DRAFT_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
export const HAJJ_DRAFT_TOKEN = 'a'.repeat(48);

export function hajjShortPayload(overrides: Record<string, unknown> = {}) {
  return {
    first_name: 'Ahmed',
    last_name: 'Testboeker',
    gender: 'male',
    email: 'hoofd@example.com',
    phone: '0612345678',
    passport_number: 'NX0011234',
    companion_count: 2,
    passport_path: `drafts/hajj/${HAJJ_DRAFT_ID}/0/passport_1700000000000.jpg`,
    photo_path: `drafts/hajj/${HAJJ_DRAFT_ID}/0/pasfoto_1700000000000.png`,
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

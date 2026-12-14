import { describe, expect, it } from 'vitest';

import {
  clampCompanionCount,
  createEmptyForm,
  type HajjRegistrationForm,
  isDraftReusable,
  parseStoredForm,
  toRegistrationPayload,
  withDocumentPath,
  withField,
  withOnlyOwnDraftDocuments,
  withoutDocuments,
  withoutRefusedDocuments,
} from '@/lib/services/hajj-registration-form/registration-form-state';
import { validateRegistrationForm } from '@/lib/services/hajj-registration-form/registration-form-validation';
import { DUTCH_VALIDATION } from '@/lib/validations/hajj-registration-dutch';

import {
  HAJJ_DRAFT_ID,
  HAJJ_DRAFT_TOKEN,
  HAJJ_REQUIRED_RULES,
} from '../../../../stubs/hajj-registration-payload';

// Card #683 (round 2): the state of the short registration form and how it becomes the payload.

const DRAFT = { id: HAJJ_DRAFT_ID, token: HAJJ_DRAFT_TOKEN, createdAt: 0 };
const HOUR = 3_600_000;
const SEASON_MAXIMUM = 9;
const HOURS_JUST_UNDER_REUSE_LIMIT = 22;
const HOURS_REUSE_LIMIT = 23;
const BELOW_ZERO = -2;
const FRACTION = 2.7;
const ABOVE_MAXIMUM = 12;

function filledForm(): HajjRegistrationForm {
  return {
    ...createEmptyForm(),
    first_name: 'Ahmed',
    last_name: 'Testboeker',
    gender: 'male',
    email: 'hoofd@example.com',
    phone: '0612345678',
    passport_number: 'nx 001 1234',
    companion_count: 2,
    consent: true,
  };
}

describe('registration form state', () => {
  it('starts empty with no co-travellers', () => {
    expect(createEmptyForm()).toMatchObject({ companion_count: 0, consent: false, draft: null });
  });

  it('builds the short payload and sends no draft without a photo', () => {
    const payload = toRegistrationPayload({ ...filledForm(), draft: DRAFT }, '');
    expect(payload).toMatchObject({ first_name: 'Ahmed', companion_count: 2, draft_id: null });
    expect(Object.keys(payload)).not.toContain('persons');
  });

  it('sends the draft once a photo is added and drops it together with the photos', () => {
    const withPhoto = withDocumentPath({ ...filledForm(), draft: DRAFT }, 'pasfoto', 'p.png');
    expect(toRegistrationPayload(withPhoto, 'bot')).toMatchObject({
      photo_path: 'p.png',
      draft_id: DRAFT.id,
      draft_token: DRAFT.token,
      website: 'bot',
    });
    expect(withoutDocuments(withPhoto)).toMatchObject({ photo_path: null, draft: null });
  });

  it('keeps the co-traveller count a whole number within the season', () => {
    const cases: Array<[number, number]> = [
      [BELOW_ZERO, 0],
      [FRACTION, 2],
      [ABOVE_MAXIMUM, SEASON_MAXIMUM],
      [Number.NaN, 0],
    ];
    cases.forEach(([typed, kept]) => expect(clampCompanionCount(typed, SEASON_MAXIMUM)).toBe(kept));
  });

  it('reuses a draft for under 23 hours only', () => {
    expect(isDraftReusable(DRAFT, HOURS_JUST_UNDER_REUSE_LIMIT * HOUR)).toBe(true);
    expect(isDraftReusable(DRAFT, HOURS_REUSE_LIMIT * HOUR)).toBe(false);
    expect(isDraftReusable(null)).toBe(false);
  });

  it('restores only a stored form of this version, with known fields only', () => {
    const stored = { ...withField(filledForm(), 'first_name', 'Fatima'), extra: 'x' };
    expect(parseStoredForm(JSON.stringify(stored))).toMatchObject({ first_name: 'Fatima' });
    expect(parseStoredForm(JSON.stringify(stored))).not.toHaveProperty('extra');
    expect(parseStoredForm(JSON.stringify({ ...stored, version: 1 }))).toBeNull();
    expect(parseStoredForm(JSON.stringify({ ...stored, companion_count: 'twee' }))).toBeNull();
    expect(parseStoredForm('{broken')).toBeNull();
  });

  it('checks the whole form in the order of the fields', () => {
    const errors = validateRegistrationForm(
      createEmptyForm(),
      HAJJ_REQUIRED_RULES,
      DUTCH_VALIDATION,
    );
    expect(Object.keys(errors)).toEqual([
      'first_name',
      'last_name',
      'gender',
      'email',
      'phone',
      'passport_number',
      'photo_path',
      'passport_path',
      'consent',
    ]);
    const complete = withDocumentPath(
      withDocumentPath({ ...filledForm(), draft: DRAFT }, 'pasfoto', 'p.png'),
      'passport',
      'q.jpg',
    );
    expect(validateRegistrationForm(complete, HAJJ_REQUIRED_RULES, DUTCH_VALIDATION)).toEqual({});
  });
  it('drops a photo path that sits in another draft and keeps the own one', () => {
    const ownPhoto = `drafts/hajj/${HAJJ_DRAFT_ID}/0/pasfoto_1.png`;
    const otherPassport = 'drafts/hajj/11111111-2222-4333-8444-555555555555/0/passport_1.jpg';
    const raced = {
      ...createEmptyForm(),
      draft: DRAFT,
      photo_path: ownPhoto,
      passport_path: otherPassport,
    };

    const checked = withOnlyOwnDraftDocuments(raced);

    expect(checked.photo_path).toBe(ownPhoto);
    expect(checked.passport_path).toBeNull();
    expect(checked.draft).toEqual(DRAFT);
  });

  it('returns the same form when every photo sits in its own draft', () => {
    const form = {
      ...createEmptyForm(),
      draft: DRAFT,
      photo_path: `drafts/hajj/${HAJJ_DRAFT_ID}/0/pasfoto_1.png`,
    };
    expect(withOnlyOwnDraftDocuments(form)).toBe(form);
  });

  it('drops the photos the server refused', () => {
    const form = { ...createEmptyForm(), photo_path: 'a', passport_path: 'b' };
    const refused = withoutRefusedDocuments(form, ['passport_path', 'email']);
    expect(refused.photo_path).toBe('a');
    expect(refused.passport_path).toBeNull();
  });
});

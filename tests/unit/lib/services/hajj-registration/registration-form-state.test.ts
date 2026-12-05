import { describe, expect, it } from 'vitest';

import {
  createEmptyForm,
  isDraftReusable,
  parseStoredForm,
  prefillMainApplicant,
  toRegistrationPayload,
  withCounts,
  withDocumentPath,
  withFieldValue,
  withoutDocuments,
} from '@/lib/services/hajj-registration-form/registration-form-state';
import { locateFirstError } from '@/lib/services/hajj-registration-form/registration-step-validation';

// Card #683: the wizard state (localStorage, typed data only) and how it becomes the payload.

const HOUR = 3_600_000;
const HOURS_JUST_UNDER_LIMIT = 22;
const HOURS_AT_LIMIT = 23;
const JUST_UNDER_REUSE_LIMIT = HOURS_JUST_UNDER_LIMIT * HOUR;
const REUSE_LIMIT = HOURS_AT_LIMIT * HOUR;

describe('wizard form state', () => {
  it('orders adults, children and babies and keeps person 0 as the main applicant', () => {
    const form = withCounts(createEmptyForm(), { adult: 2, child: 1, baby: 1 });
    expect(form.persons.map((person) => person.person_type)).toEqual([
      'adult',
      'adult',
      'child',
      'baby',
    ]);
    expect(form.persons[0].relationship).toBe('self');
    expect(form.persons[1].relationship).toBe('');
  });

  it('keeps what was typed when the counts change', () => {
    const typed = withFieldValue(
      withCounts(createEmptyForm(), { adult: 1, child: 1, baby: 0 }),
      'persons.1.first_name',
      'Yusuf',
    );
    const resized = withCounts(typed, { adult: 2, child: 1, baby: 0 });
    expect(resized.persons[2].first_name).toBe('Yusuf');
  });

  it('copies the contact details into the main applicant only where empty', () => {
    let form = withFieldValue(createEmptyForm(), 'contact.first_name', 'Amina');
    form = withFieldValue(form, 'persons.0.last_name', 'Eigen');
    form = withFieldValue(form, 'contact.last_name', 'Contact');
    const prefilled = prefillMainApplicant(form);
    expect(prefilled.persons[0].first_name).toBe('Amina');
    expect(prefilled.persons[0].last_name).toBe('Eigen');
  });

  it('builds the payload: own e-mail as Nusuk e-mail, no contact data for children, no draft without photos', () => {
    let form = withCounts(createEmptyForm(), { adult: 1, child: 1, baby: 0 });
    form = withFieldValue(form, 'persons.0.email', 'a@example.com');
    form = withFieldValue(form, 'persons.1.email', 'kind@example.com');
    form = { ...form, draft: { id: 'd', token: 't', createdAt: Date.now() } };
    const payload = toRegistrationPayload(form, '');
    expect(payload.persons[0]).toMatchObject({
      person_key: 0,
      is_main_applicant: true,
      nusuk_account_email: 'a@example.com',
    });
    expect(payload.persons[1]).toMatchObject({
      email: null,
      nusuk_account_email: null,
      is_main_applicant: false,
    });
    expect(payload.draft_id).toBeNull();
  });

  it('sends the draft once a document is added, and a different Nusuk e-mail when asked', () => {
    let form = withDocumentPath(createEmptyForm(), {
      personIndex: 0,
      kind: 'pasfoto',
      path: 'drafts/hajj/d/0/pasfoto_1.png',
    });
    form = { ...form, draft: { id: 'd', token: 't', createdAt: Date.now() } };
    form = withFieldValue(form, 'persons.0.nusuk_email_differs', true);
    form = withFieldValue(form, 'persons.0.nusuk_account_email', 'nusuk@example.com');
    const payload = toRegistrationPayload(form, 'bot');
    expect(payload).toMatchObject({ draft_id: 'd', draft_token: 't', website: 'bot' });
    expect(payload.persons[0].nusuk_account_email).toBe('nusuk@example.com');
  });

  it('drops every document together with the draft', () => {
    const form = withDocumentPath(createEmptyForm(), {
      personIndex: 0,
      kind: 'passport',
      path: 'x',
    });
    const cleared = withoutDocuments({ ...form, draft: { id: 'd', token: 't', createdAt: 1 } });
    expect(cleared.draft).toBeNull();
    expect(cleared.persons[0].passport_path).toBeNull();
  });

  it('reuses a draft for under 23 hours only', () => {
    const now = 100 * HOUR;
    expect(
      isDraftReusable({ id: 'd', token: 't', createdAt: now - JUST_UNDER_REUSE_LIMIT }, now),
    ).toBe(true);
    expect(isDraftReusable({ id: 'd', token: 't', createdAt: now - REUSE_LIMIT }, now)).toBe(false);
    expect(isDraftReusable(null, now)).toBe(false);
  });

  it('restores only a stored form of this version', () => {
    expect(parseStoredForm(JSON.stringify(createEmptyForm()))).not.toBeNull();
    expect(parseStoredForm(JSON.stringify({ ...createEmptyForm(), version: 0 }))).toBeNull();
    expect(parseStoredForm('{broken')).toBeNull();
    expect(parseStoredForm(null)).toBeNull();
  });

  it('sends the visitor to the step of the first error', () => {
    expect(locateFirstError({ 'persons.2.email': 'x' })).toEqual({ step: 3, personIndex: 2 });
    expect(locateFirstError({ 'address.city': 'x' })).toEqual({ step: 2, personIndex: 0 });
    expect(locateFirstError({ consent: 'x' })).toEqual({ step: 4, personIndex: 0 });
    expect(locateFirstError({})).toBeNull();
  });
});

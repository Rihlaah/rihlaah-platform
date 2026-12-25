import { describe, expect, it, vi } from 'vitest';

import { fetchHajjRegistrationRow } from '@/lib/repositories/hajj-dashboard-repository';
import { toRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-detail-mapper';

import type {
  HajjRegistrationPersonRow,
  HajjRegistrationRow,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #770: the whole registration for the organiser's detail page. Storage paths, the draft and
// the link token never leave the server: a document is a boolean.

function person(overrides: Partial<HajjRegistrationPersonRow> = {}): HajjRegistrationPersonRow {
  return {
    id: 'person-1',
    sort_order: 0,
    person_type: 'adult',
    relationship: 'self',
    is_main_applicant: true,
    first_name: 'Aisha',
    last_name: 'Jansen',
    gender: 'female',
    date_of_birth: '1980-02-03',
    nationality: 'NL',
    email: 'aisha@example.com',
    phone: '0611111111',
    nusuk_account_email: 'nusuk@example.com',
    passport_number: 'NX1234567',
    passport_expiry_date: '2032-01-01',
    passport_path: 'drafts/hajj/secret-draft/0/passport.jpg',
    photo_path: null,
    room_type: '2-persoons',
    pilgrim_id: null,
    previous_pilgrim_id: null,
    ...overrides,
  };
}

function registration(overrides: Partial<HajjRegistrationRow> = {}): HajjRegistrationRow {
  return {
    id: 'reg-1',
    registration_number: 'HAJ-1',
    status: 'package_bought',
    status_reason: null,
    source: 'public',
    created_at: '2026-12-01T10:00:00Z',
    consent_at: '2026-12-01T09:59:00Z',
    companion_count: 1,
    contact_first_name: 'Contact',
    contact_last_name: 'Persoon',
    contact_email: 'c@example.com',
    contact_phone: '061',
    street: 'Teststraat',
    house_number: '1',
    postal_code: '1000AA',
    city: 'Amsterdam',
    country_code: 'NL',
    emergency_contact_name: 'Nood',
    emergency_contact_phone: '0687654321',
    emergency_contact_relationship: 'broer',
    package_id: 'package-1',
    room_type: '4-persoons',
    nusuk_reference: 'NSK-1',
    nusuk_confirmation_path: 'drafts/hajj/secret-draft/nusuk/a.pdf',
    trip_id: null,
    package_check_requested_at: '2026-12-02T09:00:00Z',
    package_reminder_count: 2,
    package_reported_at: null,
    reported_person_count: null,
    details_requested_at: null,
    details_reminder_count: 0,
    details_submitted_at: null,
    customer_updated_at: '2026-12-03T09:00:00Z',
    season: {
      id: 'season-1',
      label: 'Hadj',
      slug: 'hadj-mei-2027',
      hijri_year: 1448,
      max_persons: 6,
    },
    persons: [person()],
    ...overrides,
  };
}

const OTHER_NUMBER = 3;

describe('toRegistrationDetail', () => {
  it('maps the registration, its season, address, emergency contact and package', () => {
    const detail = toRegistrationDetail(registration(), 'Hadj mei 2027');

    expect(detail).toMatchObject({
      status: 'package_bought',
      season: { id: 'season-1', slug: 'hadj-mei-2027', name: 'Hadj mei 2027', maxPersons: 6 },
      address: { street: 'Teststraat', houseNumber: '1', postalCode: '1000AA', city: 'Amsterdam' },
      emergency: { name: 'Nood', phone: '0687654321', relationship: 'broer' },
      packageId: 'package-1',
      roomType: '4-persoons',
      nusukReference: 'NSK-1',
      hasNusukConfirmation: true,
      packageCheckRequestedAt: '2026-12-02T09:00:00Z',
      packageReminderCount: 2,
      customerUpdatedAt: '2026-12-03T09:00:00Z',
      tripId: null,
    });
  });

  // Card #830: the same rule as the list.
  it.each([
    ['another number, handed in', OTHER_NUMBER, '2026-12-05T09:00:00Z', true],
    ['another number, not handed in yet', OTHER_NUMBER, null, false],
    ['the same number', 2, '2026-12-05T09:00:00Z', false],
    ['no number of step 1', null, '2026-12-05T09:00:00Z', false],
  ])('marks a different number of travellers: %s', (_label, reported, submittedAt, mismatch) => {
    const row = registration({
      companion_count: 1,
      reported_person_count: reported,
      details_submitted_at: submittedAt,
    });

    expect(toRegistrationDetail(row, 'Hadj').personCountMismatch).toBe(mismatch);
  });

  it('maps every person with booleans for the documents', () => {
    const [main] = toRegistrationDetail(registration(), 'Hadj').persons;

    expect(main).toEqual({
      id: 'person-1',
      isMainApplicant: true,
      personType: 'adult',
      relationship: 'self',
      firstName: 'Aisha',
      lastName: 'Jansen',
      gender: 'female',
      dateOfBirth: '1980-02-03',
      nationality: 'NL',
      email: 'aisha@example.com',
      phone: '0611111111',
      nusukAccountEmail: 'nusuk@example.com',
      passportNumber: 'NX1234567',
      passportExpiryDate: '2032-01-01',
      roomType: '2-persoons',
      hasPhoto: false,
      hasPassportCopy: true,
      isOffTrip: false,
    });
  });

  it('puts the main applicant first and the others in their order', () => {
    const rows = [
      person({ id: 'p3', sort_order: 2, is_main_applicant: false }),
      person({ id: 'p1' }),
      person({ id: 'p2', sort_order: 1, is_main_applicant: false }),
    ];

    const detail = toRegistrationDetail(registration({ persons: rows }), 'Hadj');

    expect(detail.persons.map(({ id }) => id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('never carries a storage path to the browser', () => {
    const detail = toRegistrationDetail(registration(), 'Hadj');

    expect(JSON.stringify(detail)).not.toMatch(/drafts\/|_path|draft_id|token/);
  });

  it('has no persons and no confirmation when there are none', () => {
    const detail = toRegistrationDetail(
      registration({ persons: null, nusuk_confirmation_path: null }),
      'Hadj',
    );

    expect(detail.persons).toEqual([]);
    expect(detail.hasNusukConfirmation).toBe(false);
  });
});

describe('a traveller who is off the trip', () => {
  const PILGRIM = '11111111-1111-4111-8111-111111111111';
  const offTrip = (status: string, links: Partial<HajjRegistrationPersonRow>) =>
    toRegistrationDetail(registration({ status, persons: [person(links)] }), 'Hadj').persons[0]!
      .isOffTrip;

  it('had a pilgrim on the trip and has none any more', () => {
    expect(offTrip('converted', { previous_pilgrim_id: PILGRIM })).toBe(true);
    expect(offTrip('converted', { previous_pilgrim_id: PILGRIM, pilgrim_id: PILGRIM })).toBe(false);
    expect(offTrip('converted', {})).toBe(false);
  });

  it('does not exist while the registration is on no trip', () => {
    expect(offTrip('package_bought', { previous_pilgrim_id: PILGRIM })).toBe(false);
    expect(offTrip('cancelled', { previous_pilgrim_id: PILGRIM })).toBe(false);
  });

  it('is told without the ids of the pilgrim', () => {
    const detail = toRegistrationDetail(
      registration({ status: 'converted', persons: [person({ previous_pilgrim_id: PILGRIM })] }),
      'Hadj',
    );
    expect(JSON.stringify(detail)).not.toContain(PILGRIM);
  });

  it('is read from the two columns the removal leaves behind', async () => {
    const select = vi.fn(() => ({
      eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
    }));
    const client = { from: () => ({ select }) } as unknown as SupabaseClient;
    await fetchHajjRegistrationRow(client, 'reg-1');
    expect(select).toHaveBeenCalledWith(
      expect.stringMatching(/hajj_registration_persons\([^)]*pilgrim_id, previous_pilgrim_id\)/),
    );
  });
});

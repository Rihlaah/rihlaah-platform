import { describe, expect, it } from 'vitest';

import {
  toDashboardSeason,
  toRegistrationDetail,
  toRegistrationListRow,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-mappers';

import type {
  HajjListRpcRow,
  HajjRegistrationPersonRow,
  HajjRegistrationRow,
  HajjSeasonRow,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';

// Card #683: the mappers turn database rows into what the browser may see. The storage paths never
// leave the server: they become booleans.

const SEASON_ROW: HajjSeasonRow = {
  id: 'season-1',
  label: 'Hadj 2027',
  slug: 'hadj-mei-2027',
  hijri_year: 1448,
  status: 'published',
  expected_start_date: '2027-05-10',
  expected_end_date: '2027-05-30',
  hajj_registrations: [{ count: 12 }],
};

function listRow(overrides: Partial<HajjListRpcRow> = {}): HajjListRpcRow {
  return {
    registration_id: 'reg-1',
    registration_number: 'HAJ-2027-05-0001',
    status: 'new',
    created_at: '2026-12-01T10:00:00Z',
    contact_first_name: 'Contact',
    contact_last_name: 'Persoon',
    contact_email: 'contact@example.com',
    contact_phone: '0612345678',
    companion_count: 2,
    main_person_id: 'person-1',
    main_first_name: 'Aisha',
    main_last_name: 'Jansen',
    main_gender: 'female',
    main_passport_number: 'NX1234567',
    has_passport_copy: true,
    has_photo: false,
    total_count: 7,
    status_reason: null,
    package_name: 'Comfort',
    package_request_sent_at: '2026-12-02T09:00:00Z',
    reminder_count: 1,
    submitted_at: null,
    changed_by_customer: false,
    missing: [{ code: 'PERSON_FIELD_MISSING', field: 'photo', person_id: 'person-1' }],
    ...overrides,
  };
}

function person(overrides: Partial<HajjRegistrationPersonRow> = {}): HajjRegistrationPersonRow {
  return {
    id: 'person-1',
    sort_order: 0,
    is_main_applicant: true,
    first_name: 'Aisha',
    last_name: 'Jansen',
    gender: 'female',
    email: 'aisha@example.com',
    phone: '0611111111',
    passport_number: 'NX1234567',
    passport_path: 'drafts/hajj/secret-draft/passport.jpg',
    photo_path: null,
    ...overrides,
  };
}

type SeasonEmbed = NonNullable<HajjRegistrationRow['season']>;

function registrationRow(
  persons: HajjRegistrationPersonRow[],
  season: Partial<SeasonEmbed> = {},
): HajjRegistrationRow {
  return {
    id: 'reg-1',
    registration_number: 'HAJ-2027-05-0001',
    status: 'new',
    source: 'public_form',
    created_at: '2026-12-01T10:00:00Z',
    consent_at: '2026-12-01T09:59:00Z',
    companion_count: 2,
    contact_first_name: 'Contact',
    contact_last_name: 'Persoon',
    contact_email: 'contact@example.com',
    contact_phone: '0612345678',
    season: {
      id: 'season-1',
      label: 'Hadj 2027',
      slug: 'hadj-mei-2027',
      hijri_year: 1448,
      passport_copy_requirement: 'required',
      photo_requirement: 'optional',
      ...season,
    },
    persons,
  };
}

describe('toDashboardSeason', () => {
  it('shows the season name with its month and the registration count', () => {
    expect(toDashboardSeason(SEASON_ROW)).toEqual({
      id: 'season-1',
      slug: 'hadj-mei-2027',
      name: 'Hadj mei 2027',
      registrationCount: 12,
    });
  });

  it('counts zero when the embedded count is missing', () => {
    expect(toDashboardSeason({ ...SEASON_ROW, hajj_registrations: null }).registrationCount).toBe(
      0,
    );
  });
});

describe('toRegistrationListRow', () => {
  it('uses the main booker name and the contact e-mail and phone', () => {
    expect(toRegistrationListRow(listRow())).toEqual({
      id: 'reg-1',
      registrationNumber: 'HAJ-2027-05-0001',
      name: 'Aisha Jansen',
      email: 'contact@example.com',
      phone: '0612345678',
      companionCount: 2,
      hasPhoto: false,
      hasPassportCopy: true,
      createdAt: '2026-12-01T10:00:00Z',
      status: 'new',
      packageName: 'Comfort',
      missing: [{ code: 'PERSON_FIELD_MISSING', field: 'photo' }],
      changedByCustomer: false,
      packageRequestSentAt: '2026-12-02T09:00:00Z',
      reminderCount: 1,
      submittedAt: null,
    });
  });

  it('keeps an unknown completeness apart from a complete registration', () => {
    expect(toRegistrationListRow(listRow({ missing: null })).missing).toBeNull();
    expect(toRegistrationListRow(listRow({ missing: [] })).missing).toEqual([]);
  });

  it('passes the customer change mark and the submission moment on', () => {
    const row = listRow({
      status: 'package_bought',
      changed_by_customer: true,
      submitted_at: '2026-12-03T11:00:00Z',
    });

    expect(toRegistrationListRow(row)).toMatchObject({
      status: 'package_bought',
      changedByCustomer: true,
      submittedAt: '2026-12-03T11:00:00Z',
    });
  });

  it('falls back to the contact name without a main booker', () => {
    const row = listRow({ main_person_id: null, main_first_name: null, main_last_name: null });

    expect(toRegistrationListRow(row).name).toBe('Contact Persoon');
  });
});

describe('toRegistrationDetail', () => {
  it('maps the main booker and turns the paths into booleans', () => {
    const detail = toRegistrationDetail(registrationRow([person()]), 'Hadj mei 2027');

    expect(detail.mainBooker).toEqual({
      firstName: 'Aisha',
      lastName: 'Jansen',
      gender: 'female',
      email: 'aisha@example.com',
      phone: '0611111111',
      passportNumber: 'NX1234567',
      hasPassportCopy: true,
      hasPhoto: false,
      documents: { passport: 'present', photo: 'addable' },
    });
    expect(detail.season).toEqual({ id: 'season-1', slug: 'hadj-mei-2027', name: 'Hadj mei 2027' });
  });

  it('never carries a storage path or draft id to the browser', () => {
    const detail = toRegistrationDetail(registrationRow([person()]), 'Hadj mei 2027');

    expect(JSON.stringify(detail)).not.toMatch(/drafts\/|passport_path|photo_path|draft_id/);
  });

  it('picks the main applicant, not the first person', () => {
    const companion = person({ id: 'person-2', is_main_applicant: false, first_name: 'Omar' });
    const detail = toRegistrationDetail(registrationRow([companion, person()]), 'Hadj mei 2027');

    expect(detail.mainBooker?.firstName).toBe('Aisha');
  });

  it('has no main booker when no person is the main applicant', () => {
    const companion = person({ is_main_applicant: false });

    expect(toRegistrationDetail(registrationRow([companion]), 'Hadj').mainBooker).toBeNull();
  });
});

describe('toRegistrationDetail document states', () => {
  function documentsOf(
    overrides: Partial<HajjRegistrationPersonRow>,
    season: Partial<SeasonEmbed> = {},
  ) {
    return toRegistrationDetail(registrationRow([person(overrides)], season), 'Hadj').mainBooker
      ?.documents;
  }

  it('calls a missing document addable while the season asks for it', () => {
    const documents = documentsOf(
      { passport_path: null, photo_path: null },
      { passport_copy_requirement: 'required', photo_requirement: 'optional' },
    );

    expect(documents).toEqual({ passport: 'addable', photo: 'addable' });
  });

  it('calls a missing document not requested when the season hides it', () => {
    const documents = documentsOf(
      { passport_path: null, photo_path: null },
      { passport_copy_requirement: 'hidden', photo_requirement: 'hidden' },
    );

    expect(documents).toEqual({ passport: 'not_requested', photo: 'not_requested' });
  });

  it('keeps a stored file present even when the season hides that document now', () => {
    const documents = documentsOf(
      { passport_path: 'drafts/hajj/d/0/passport_1.jpg', photo_path: 'drafts/hajj/d/0/p_1.png' },
      { passport_copy_requirement: 'hidden', photo_requirement: 'hidden' },
    );

    expect(documents).toEqual({ passport: 'present', photo: 'present' });
  });

  it('offers nothing to add when the season requirement is unknown', () => {
    const documents = documentsOf(
      { passport_path: null, photo_path: null },
      { passport_copy_requirement: undefined, photo_requirement: null },
    );

    expect(documents).toEqual({ passport: 'not_requested', photo: 'not_requested' });
  });
});

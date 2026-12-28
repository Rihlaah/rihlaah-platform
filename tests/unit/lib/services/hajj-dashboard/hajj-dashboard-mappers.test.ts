import { describe, expect, it } from 'vitest';

import {
  toDashboardSeason,
  toRegistrationListRow,
  toViewCounts,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-mappers';

import { listRpcRow } from '../../../../stubs/hajj-list-rpc-row';

import type { HajjSeasonRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';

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
    const row = listRpcRow({
      package_name: 'Comfort',
      package_check_requested_at: '2026-12-02T09:00:00Z',
      package_reminder_count: 1,
      missing: [{ code: 'PERSON_FIELD_MISSING', field: 'photo', person_id: 'person-1' }],
    });

    expect(toRegistrationListRow(row)).toEqual({
      id: 'reg-1',
      registrationNumber: 'HAJ-2027-05-0001',
      name: 'Aisha Jansen',
      email: 'contact@example.com',
      phone: '0612345678',
      travellerCount: 3,
      createdAt: '2026-12-01T10:30:00Z',
      status: 'new',
      displayStatus: 'new',
      packageName: 'Comfort',
      missing: [{ code: 'PERSON_FIELD_MISSING', field: 'photo' }],
      changedByCustomer: false,
      packageCheckRequestedAt: '2026-12-02T09:00:00Z',
      packageReminderCount: 1,
      packageReportedAt: null,
      reportedPersonCount: null,
      detailsRequestedAt: null,
      detailsReminderCount: 0,
      detailsSubmittedAt: null,
      detailsState: null,
      detailsFilled: null,
      detailsTotal: null,
    });
  });

  it('keeps an unknown completeness apart from a complete registration', () => {
    expect(toRegistrationListRow(listRpcRow({ missing: null })).missing).toBeNull();
    expect(toRegistrationListRow(listRpcRow({ missing: [] })).missing).toEqual([]);
  });

  it('passes the customer change mark and both steps on', () => {
    const row = listRpcRow({
      status: 'package_bought',
      changed_by_customer: true,
      package_reported_at: '2026-12-02T11:00:00Z',
      reported_person_count: 4,
      details_submitted_at: '2026-12-03T11:00:00Z',
      details_state: 'submitted',
      details_filled: 4,
      details_total: 7,
    });

    expect(toRegistrationListRow(row)).toMatchObject({
      status: 'package_bought',
      changedByCustomer: true,
      packageReportedAt: '2026-12-02T11:00:00Z',
      reportedPersonCount: 4,
      detailsSubmittedAt: '2026-12-03T11:00:00Z',
      detailsState: 'submitted',
      travellerCount: 4,
      detailsFilled: 4,
      detailsTotal: 7,
    });
  });

  // Card #764: the database decides; an unknown one shows the status itself.
  it.each([
    ['ready', 'ready'],
    ['future', 'package_bought'],
  ])('shows the display status %s as %s', (displayStatus, shown) => {
    const row = listRpcRow({ status: 'package_bought', display_status: displayStatus });

    expect(toRegistrationListRow(row)).toMatchObject({
      status: 'package_bought',
      displayStatus: shown,
    });
  });

  it('falls back to the contact name without a main booker', () => {
    const row = listRpcRow({ main_person_id: null, main_first_name: null, main_last_name: null });

    expect(toRegistrationListRow(row).name).toBe('Contact Persoon');
  });
});

describe('toViewCounts', () => {
  it('counts per view and leaves out a view this version does not know', () => {
    const counts = toViewCounts([
      { view: 'active', registrations: '3', travellers: '7' },
      { view: 'ask_package', registrations: 1, travellers: 1 },
      { view: 'future', registrations: 9, travellers: 9 },
    ]);

    expect(counts).toEqual({
      active: { registrations: 3, travellers: 7 },
      ask_package: { registrations: 1, travellers: 1 },
    });
  });
});

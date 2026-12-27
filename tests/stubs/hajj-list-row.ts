import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Cards #683 and #764: one registration as the organiser's list receives it.

export function listRow(overrides: Partial<HajjRegistrationListRow> = {}): HajjRegistrationListRow {
  return {
    id: 'reg-1',
    registrationNumber: 'HAJ-2027-05-0001',
    name: 'Aisha Jansen',
    email: 'aisha@example.com',
    phone: '0612345678',
    travellerCount: 3,
    createdAt: '2026-12-01T10:30:00Z',
    status: 'new',
    displayStatus: overrides.status ?? 'new',
    packageName: null,
    missing: [],
    changedByCustomer: false,
    packageCheckRequestedAt: null,
    packageReminderCount: 0,
    packageReportedAt: null,
    reportedPersonCount: null,
    detailsRequestedAt: null,
    detailsReminderCount: 0,
    detailsSubmittedAt: null,
    detailsState: null,
    detailsFilled: null,
    detailsTotal: null,
    ...overrides,
  };
}

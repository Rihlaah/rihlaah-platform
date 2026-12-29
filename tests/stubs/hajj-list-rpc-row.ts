import type { HajjListRpcRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';

// Card #764: one row of rpc_list_hajj_registrations.

export function listRpcRow(overrides: Partial<HajjListRpcRow> = {}): HajjListRpcRow {
  return {
    registration_id: 'reg-1',
    registration_number: 'HAJ-2027-05-0001',
    status: 'new',
    display_status: overrides.status ?? 'new',
    created_at: '2026-12-01T10:30:00Z',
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
    has_passport_copy: false,
    has_photo: true,
    total_count: 1,
    status_reason: null,
    package_name: null,
    package_check_requested_at: null,
    package_reminder_count: 0,
    package_reported_at: null,
    reported_person_count: null,
    details_requested_at: null,
    details_reminder_count: 0,
    details_submitted_at: null,
    details_state: null,
    details_filled: null,
    details_total: null,
    changed_by_customer: false,
    missing: [],
    ...overrides,
  };
}

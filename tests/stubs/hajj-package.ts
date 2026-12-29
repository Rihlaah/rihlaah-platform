import { vi } from 'vitest';

import type { HajjPackageRpcOpen } from '@/lib/services/hajj-package/package-types';

// Card #768: the data of the personal Hajj package page, as the service-role functions of
// rihlaah-backend return it, and a stand-in for the Supabase client that answers them.

export const PACKAGE_TOKEN = 'f0'.repeat(32);
export const PACKAGE_ORG_ID = '11111111-1111-4111-8111-111111111111';
export const PACKAGE_SEASON_ID = '55555555-5555-4555-8555-555555555555';
export const PACKAGE_REGISTRATION_ID = '66666666-6666-4666-8666-666666666666';
export const PACKAGE_DRAFT_ID = '77777777-7777-4777-8777-777777777777';
export const PACKAGE_ID = '88888888-8888-4888-8888-888888888888';
export const MAIN_PERSON_ID = '99999999-9999-4999-8999-999999999999';
export const CHILD_PERSON_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

export function packagePerson(overrides: Partial<HajjPackageRpcOpen['persons'][number]> = {}) {
  return {
    id: MAIN_PERSON_ID,
    sort_order: 0,
    outside_count: false,
    is_main_applicant: true,
    person_type: 'adult' as const,
    relationship: null,
    first_name: 'Yusuf',
    last_name: 'El Amrani',
    gender: 'male',
    date_of_birth: null,
    nationality: null,
    email: 'yusuf@example.test',
    phone: '0612345678',
    nusuk_account_email: null,
    passport_number: 'NX123456',
    passport_expiry_date: null,
    room_type: null,
    has_passport_copy: false,
    has_photo: false,
    passport_valid: null,
    ...overrides,
  };
}

export function openRegistration(
  overrides: {
    registration?: Partial<HajjPackageRpcOpen['registration']>;
    persons?: HajjPackageRpcOpen['persons'];
    packages?: HajjPackageRpcOpen['packages'];
    missing?: HajjPackageRpcOpen['missing'];
  } = {},
): HajjPackageRpcOpen {
  return {
    state: 'open',
    organization_id: PACKAGE_ORG_ID,
    season_id: PACKAGE_SEASON_ID,
    registration: {
      id: PACKAGE_REGISTRATION_ID,
      registration_number: 'HAJJ-2027-00984',
      status: 'new',
      step: 'package_check',
      package_id: null,
      room_type: null,
      nusuk_reference: null,
      has_nusuk_confirmation: false,
      draft_id: PACKAGE_DRAFT_ID,
      contact: {
        first_name: 'Yusuf',
        last_name: 'El Amrani',
        email: 'yusuf@example.test',
        phone: '0612345678',
      },
      address: {
        street: null,
        house_number: null,
        postal_code: null,
        city: null,
        country_code: 'NL',
      },
      emergency: { name: null, phone: null, relationship: null },
      max_persons: 4,
      reported_person_count: null,
      package_reported_at: null,
      details_requested_at: null,
      details_submitted_at: null,
      submitted_at: null,
      customer_updated_at: null,
      ...overrides.registration,
    },
    persons: overrides.persons ?? [packagePerson()],
    packages: overrides.packages ?? [
      {
        id: PACKAGE_ID,
        name: 'Comfort',
        nusuk_package_name: 'Kidana 12',
        category: null,
        room_types: ['2-persoons', '4-persoons'],
        sort_order: 0,
        is_active: true,
      },
    ],
    missing: overrides.missing === undefined ? [{ code: 'PACKAGE_MISSING' }] : overrides.missing,
  };
}

export function convertedRegistration() {
  return {
    state: 'converted' as const,
    organization_id: PACKAGE_ORG_ID,
    season_id: PACKAGE_SEASON_ID,
    registration_number: 'HAJJ-2027-00984',
    trip: { name: 'Hadj 2027', start_date: '2027-05-10', end_date: '2027-06-02' },
  };
}

export const PACKAGE_SEASON_ROW = {
  id: PACKAGE_SEASON_ID,
  organization_id: PACKAGE_ORG_ID,
  slug: 'hadj-2027',
  label: 'Hadj 2027',
  expected_start_date: '2027-05-10',
  max_persons: 4,
};

export const PACKAGE_ORGANIZATION_ROW = {
  id: PACKAGE_ORG_ID,
  slug: 'acme',
  company_name: 'Acme Reizen',
  email: 'info@acme.test',
  phone: '020 1234567',
  status: 'active',
  hajj_enabled: true,
};

type RpcAnswer = {
  data?: unknown;
  error?: { message: string; code?: string; details?: string } | null;
};

function tableBuilder(rows: Record<string, unknown>[]) {
  let matching = rows;
  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      matching = matching.filter((row) => row[column] === value);
      return builder;
    },
    maybeSingle: async () => ({ data: matching[0] ?? null, error: null }),
  };
  return builder;
}

/** The service-role client of the package page: its functions and the two tables it reads. */
export function fakePackageDb() {
  const answers = new Map<string, RpcAnswer>([
    ['rpc_get_hajj_registration_by_token', { data: openRegistration() }],
    ['rpc_report_hajj_package', { data: openRegistration() }],
    ['rpc_submit_hajj_details', { data: openRegistration() }],
    ['rpc_submit_hajj_package', { data: openRegistration() }],
    ['rpc_report_hajj_no_package', { data: openRegistration() }],
    ['rpc_ensure_hajj_registration_draft', { data: PACKAGE_DRAFT_ID }],
  ]);
  const rpc = vi.fn(async (name: string, _params: Record<string, unknown>) => {
    const answer = answers.get(name);
    return { data: answer?.data ?? null, error: answer?.error ?? null };
  });
  const tables: Record<string, Record<string, unknown>[]> = {
    hajj_seasons: [PACKAGE_SEASON_ROW],
    organizations: [PACKAGE_ORGANIZATION_ROW],
  };
  return {
    rpc,
    tables,
    answer(name: string, answer: RpcAnswer) {
      answers.set(name, answer);
    },
    refuse(name: string, message: string, code = 'P0001') {
      answers.set(name, { error: { message, code } });
    },
    callsOf(name: string) {
      return rpc.mock.calls.filter((call) => call[0] === name).map((call) => call[1]);
    },
    client: { rpc, from: (table: string) => tableBuilder(tables[table] ?? []) },
  };
}

export type FakePackageDb = ReturnType<typeof fakePackageDb>;

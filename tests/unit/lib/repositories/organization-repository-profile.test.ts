import { beforeEach, expect, it, vi } from 'vitest';

import type { OrganizationFormData } from '@/lib/types';

// Card #816: the profile save writes the profile and nothing Rihlaah decides about.

const updateMock = vi.hoisted(() => vi.fn());
const tablesRead = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      tablesRead(table);
      return {
        update: (payload: Record<string, unknown>) => {
          updateMock(payload);
          return {
            eq: () => ({
              select: () => ({ single: async () => ({ data: { id: 'org-1' }, error: null }) }),
            }),
          };
        },
      };
    },
  },
}));

const { organizationService } = await import('@/lib/repositories/organization-repository');

/** The columns the database lets an organizer change (guard_organizations_profile_columns). */
const PROFILE_COLUMNS = [
  'address',
  'billing_email',
  'city',
  'coc_number',
  'company_name',
  'contact_email',
  'contact_first_name',
  'contact_last_name',
  'contact_mobile',
  'default_locale',
  'email',
  'iban',
  'mobile',
  'phone',
  'postal_code',
  'updated_at',
  'vat_number',
];

beforeEach(() => {
  vi.clearAllMocks();
});

it('sends the profile columns only, whatever the form holds', async () => {
  const form = {
    company_name: 'Acme',
    iban: 'NL00TEST',
    status: 'inactive',
    subscription_plan: 'max',
    stripe_account_id: 'acct_1',
    application_fee_percentage: 0,
  } as Partial<OrganizationFormData>;

  await organizationService.update('org-1', form);

  expect(Object.keys(updateMock.mock.calls[0]![0]).sort()).toEqual(PROFILE_COLUMNS);
  expect(updateMock.mock.calls[0]![0]).toMatchObject({ company_name: 'Acme', iban: 'NL00TEST' });
});

it('leaves the accounts of the company alone', async () => {
  await organizationService.update('org-1', { company_name: 'Acme' });

  expect(tablesRead.mock.calls).toEqual([['organizations']]);
});

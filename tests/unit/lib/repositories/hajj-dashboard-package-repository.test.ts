import { describe, expect, it, vi } from 'vitest';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #769: who a package mail goes to. The mail names the season with the month of its expected
// start, as the season page does, so both reads ask for that date. They also ask when a
// request went out before: nobody is asked twice by accident.

const mocks = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ from: mocks.from }) }));

const { fetchHajjReminderRecipient, fetchHajjRequestRecipient, stampHajjRequest } =
  await import('@/lib/repositories/hajj-dashboard-package-repository');

const COLUMNS = [
  'season:hajj_seasons(slug, label, expected_start_date)',
  'package_check_requested_at',
  'package_reminder_count',
  'details_requested_at',
  'details_reminder_count',
];

const expectColumns = (selected: unknown) =>
  COLUMNS.forEach((column) => expect(selected).toContain(column));

/** A query builder that answers with nothing, however it ends. */
function emptyClient() {
  const answer = { data: null, error: null };
  const builder: Record<string, unknown> = {
    then: (resolve: (value: typeof answer) => unknown) => resolve(answer),
    maybeSingle: async () => answer,
  };
  for (const method of ['from', 'select', 'eq', 'is', 'order', 'limit', 'gt', 'update']) {
    builder[method] = vi.fn(() => builder);
  }
  return builder as unknown as SupabaseClient &
    Record<'select' | 'eq' | 'is' | 'update', ReturnType<typeof vi.fn>>;
}

describe('the columns the package mail needs', () => {
  it('are in the read for one customer of the organisation', async () => {
    const client = emptyClient();
    const key = { registrationId: 'reg-1', organizationId: 'org-1' };

    await expect(fetchHajjRequestRecipient(client, key)).resolves.toBeNull();

    expectColumns(client.select.mock.calls[0]?.[0]);
    expect(client.eq.mock.calls).toEqual([
      ['id', 'reg-1'],
      ['organization_id', 'org-1'],
    ]);
  });

  it('are in the read of a reminder', async () => {
    const client = emptyClient();
    mocks.from.mockReturnValue(client);

    await fetchHajjReminderRecipient({ registrationId: 'reg-1', organizationId: 'org-1' });

    expectColumns(client.select.mock.calls[0]?.[0]);
  });
});

// Card #830: each step has its own stamp.
describe('the two steps', () => {
  it.each([
    ['package_check', 'package_check_requested_at', 'package_reminder_count'],
    ['details', 'details_requested_at', 'details_reminder_count'],
  ] as const)('stamps %s and starts only its reminders again', async (step, stamp, reminders) => {
    const client = emptyClient();
    mocks.from.mockReturnValue(client);

    await stampHajjRequest({ registrationId: 'reg-1', organizationId: 'org-1', step });

    expect(client.update).toHaveBeenCalledWith({ [stamp]: expect.any(String), [reminders]: 0 });
  });
});

import { describe, expect, it, vi } from 'vitest';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #769: who a package mail goes to. The mail names the season with the month of its expected
// start, as the season page does, so both reads ask for that date. They also ask whether a request
// or reminder went out before: only then can a failed mail have cost the customer a link.

const mocks = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ from: mocks.from }) }));

const { fetchHajjReminderRecipient, listHajjRequestRecipients, stampHajjRequest } =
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
  it('are in the list of new registrations', async () => {
    const client = emptyClient();

    await listHajjRequestRecipients(client, {
      organizationId: 'org-1',
      seasonId: 'season-1',
      step: 'package_check',
      after: null,
      limit: 1,
    });

    expectColumns(client.select.mock.calls[0]?.[0]);
  });

  it('are in the read of a reminder', async () => {
    const client = emptyClient();
    mocks.from.mockReturnValue(client);

    await fetchHajjReminderRecipient({ registrationId: 'reg-1', organizationId: 'org-1' });

    expectColumns(client.select.mock.calls[0]?.[0]);
  });
});

// Card #830: each step has its own recipients and its own stamp.
describe('the two steps', () => {
  const page = { organizationId: 'org-1', seasonId: 'season-1', after: null, limit: 1 };

  it('asks for the package at the new registrations', async () => {
    const client = emptyClient();

    await listHajjRequestRecipients(client, { ...page, step: 'package_check' });

    expect(client.eq).toHaveBeenCalledWith('status', 'new');
    expect(client.is).not.toHaveBeenCalled();
  });

  it('asks for the details where a package is reported and they were not handed in', async () => {
    const client = emptyClient();

    await listHajjRequestRecipients(client, { ...page, step: 'details' });

    expect(client.eq).toHaveBeenCalledWith('status', 'package_bought');
    expect(client.is).toHaveBeenCalledWith('details_submitted_at', null);
  });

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

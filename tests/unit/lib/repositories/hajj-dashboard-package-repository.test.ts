import { describe, expect, it, vi } from 'vitest';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #769: who a package mail goes to. The mail names the season with the month of its expected
// start, as the season page does, so both reads ask for that date. They also ask whether a request
// or reminder went out before: only then can a failed mail have cost the customer a link.

const mocks = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ from: mocks.from }) }));

const { fetchHajjReminderRecipient, listNewHajjRegistrations } =
  await import('@/lib/repositories/hajj-dashboard-package-repository');

const COLUMNS = [
  'season:hajj_seasons(slug, label, expected_start_date)',
  'package_request_sent_at',
  'reminder_count',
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
  for (const method of ['from', 'select', 'eq', 'order', 'limit', 'gt']) {
    builder[method] = vi.fn(() => builder);
  }
  return builder as unknown as SupabaseClient & { select: ReturnType<typeof vi.fn> };
}

describe('the columns the package mail needs', () => {
  it('are in the list of new registrations', async () => {
    const client = emptyClient();

    await listNewHajjRegistrations(client, {
      organizationId: 'org-1',
      seasonId: 'season-1',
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
